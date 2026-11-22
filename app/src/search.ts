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

// Empty or missing means "no filter". A guide matches when its array overlaps the selection.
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

// Chunks arrive best-first, so the first chunk seen for a guide is its best.
export function collapseByGuide(hits: ChunkHit[], max = 5): ChunkHit[] {
  const seen = new Set<string>();
  const guides: ChunkHit[] = [];
  for (const hit of hits) {
    if (seen.has(hit.docId)) continue;
    seen.add(hit.docId);
    guides.push(hit);
    if (guides.length === max) break;
  }
  return guides;
}

export async function searchGuides(
  pool: pg.Pool,
  query: string,
  embed: Embedder = embedQuery,
  filters: Filters = {},
): Promise<ChunkHit[]> {
  return collapseByGuide(await searchChunks(pool, query, 20, embed, filters));
}
