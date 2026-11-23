import pg from "pg";
import { EMBEDDING_MODEL, embedQuery, type Embedder } from "./embed";

export type ChunkHit = {
  chunkId: string;
  docId: string;
  title: string;
  context: string[];
  url: string;
  text: string;
  score: number;
};

// Empty or missing means "no filter". A document matches when its array overlaps the selection.
export type Filters = { audience?: string[]; theme?: string[] };

export function createPool(): pg.Pool {
  return new pg.Pool({
    connectionString:
      process.env.DATABASE_URL ??
      "postgres://search:search@localhost:5432/search",
  });
}

export async function searchChunks(
  pool: pg.Pool,
  query: string,
  limit = 20,
  embed: Embedder = embedQuery,
  filters: Filters = {},
): Promise<ChunkHit[]> {
  const vector = await embed(query);
  // <=> is cosine distance, so similarity = 1 - distance. pgvector needs the
  // vector as a '[...]' literal.
  const { rows } = await pool.query(
    `SELECT chunk_id, doc_id, title, context, url, text,
            1 - (embedding <=> $1::vector) AS score
     FROM chunks
     WHERE embedding_model = $2
       AND (cardinality($4::text[]) = 0 OR audience && $4::text[])
       AND (cardinality($5::text[]) = 0 OR theme && $5::text[])
     ORDER BY embedding <=> $1::vector
     LIMIT $3`,
    [
      `[${vector.join(",")}]`,
      EMBEDDING_MODEL,
      limit,
      filters.audience ?? [],
      filters.theme ?? [],
    ],
  );
  return rows.map((r) => ({
    chunkId: r.chunk_id,
    docId: r.doc_id,
    title: r.title,
    context: r.context,
    url: r.url,
    text: r.text,
    score: Number(r.score),
  }));
}

// Chunks arrive best-first, so the first chunk seen for a document is its best.
export function collapseByDocument(hits: ChunkHit[], max = 5): ChunkHit[] {
  const seen = new Set<string>();
  const documents: ChunkHit[] = [];
  for (const hit of hits) {
    if (seen.has(hit.docId)) continue;
    seen.add(hit.docId);
    documents.push(hit);
    if (documents.length === max) break;
  }
  return documents;
}

// bge-m3 cosine scores on the full dataset: off-topic questions top out near
// 0.43, on-topic ones start near 0.60.
export const MIN_SCORE = 0.5;

// Documents arrive best-first: if the best one is too weak, nothing is a good match.
export function applyThreshold(
  documents: ChunkHit[],
  minScore = MIN_SCORE,
): ChunkHit[] {
  return documents.length > 0 && documents[0].score >= minScore
    ? documents
    : [];
}

export async function searchDocuments(
  pool: pg.Pool,
  query: string,
  embed: Embedder = embedQuery,
  filters: Filters = {},
  minScore = MIN_SCORE,
): Promise<ChunkHit[]> {
  const chunks = await searchChunks(pool, query, 20, embed, filters);
  return applyThreshold(collapseByDocument(chunks), minScore);
}
