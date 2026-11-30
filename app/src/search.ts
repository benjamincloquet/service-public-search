import pg from "pg";
import { EMBEDDING_MODEL, embedQuery, type Embedder } from "./embed";

export type ChunkHit = {
  chunkId: string;
  docId: string;
  title: string;
  surtitle: string;
  theme: string[];
  audience: string[];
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
    connectionTimeoutMillis: 5000,
  });
}

const OVER_FETCH = 20;
const MAX_RESULTS = 5;

// bge-m3 cosine scores on the full dataset: off-topic questions top out near
// 0.43, on-topic ones start near 0.60.
export const MIN_SCORE = 0.5;

export type SearchOptions = {
  embed?: Embedder;
  filters?: Filters;
  minScore?: number;
};

// An empty list has two causes the UI words differently: the Filters left no
// chunk to compare, or the best Document scored below the threshold.
export type SearchOutcome =
  | { results: ChunkHit[]; topScore: number; empty: null }
  | { results: []; topScore: number; empty: "no-good-matches" }
  | { results: []; topScore: null; empty: "nothing-matches-filters" };

export async function search(
  pool: pg.Pool,
  query: string,
  {
    embed = embedQuery,
    filters = {},
    minScore = MIN_SCORE,
  }: SearchOptions = {},
): Promise<SearchOutcome> {
  const chunks = await fetchChunks(pool, await embed(query), filters);
  const documents = collapseByDocument(chunks);
  if (documents.length === 0) {
    return { results: [], topScore: null, empty: "nothing-matches-filters" };
  }
  // Documents arrive best-first: if the best one is too weak, nothing is a good match.
  const topScore = documents[0].score;
  if (topScore < minScore) {
    return { results: [], topScore, empty: "no-good-matches" };
  }
  return { results: documents, topScore, empty: null };
}

export async function listThemes(pool: pg.Pool): Promise<string[]> {
  const { rows } = await pool.query(
    "SELECT DISTINCT unnest(theme) AS theme FROM chunks ORDER BY 1",
  );
  return rows.map((r) => r.theme);
}

async function fetchChunks(
  pool: pg.Pool,
  vector: number[],
  filters: Filters,
): Promise<ChunkHit[]> {
  // <=> is cosine distance, so similarity = 1 - distance. pgvector needs the
  // vector as a '[...]' literal.
  const { rows } = await pool.query(
    `SELECT chunk_id, doc_id, title, surtitle, theme, audience, context, url, text,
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
      OVER_FETCH,
      filters.audience ?? [],
      filters.theme ?? [],
    ],
  );
  return rows.map((r) => ({
    chunkId: r.chunk_id,
    docId: r.doc_id,
    title: r.title,
    surtitle: r.surtitle,
    theme: r.theme,
    audience: r.audience,
    context: r.context,
    url: r.url,
    text: r.text,
    score: Number(r.score),
  }));
}

// Chunks arrive best-first, so the first chunk seen for a document is its best.
function collapseByDocument(hits: ChunkHit[]): ChunkHit[] {
  const seen = new Set<string>();
  const documents: ChunkHit[] = [];
  for (const hit of hits) {
    if (seen.has(hit.docId)) continue;
    seen.add(hit.docId);
    documents.push(hit);
    if (documents.length === MAX_RESULTS) break;
  }
  return documents;
}
