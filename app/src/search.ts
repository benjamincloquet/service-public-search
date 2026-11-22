import pg from "pg";
import { EMBEDDING_MODEL, embedQuery } from "./embed.js";

export type ChunkHit = {
  chunkId: string;
  docId: string;
  title: string;
  context: string[];
  url: string;
  text: string;
  score: number;
};

export function createPool(): pg.Pool {
  return new pg.Pool({
    connectionString:
      process.env.DATABASE_URL ?? "postgres://search:search@localhost:5432/search",
  });
}

export async function searchChunks(
  pool: pg.Pool,
  query: string,
  limit = 20,
): Promise<ChunkHit[]> {
  const vector = await embedQuery(query);
  // <=> is cosine distance, so similarity = 1 - distance. pgvector needs the
  // vector as a '[...]' literal.
  const { rows } = await pool.query(
    `SELECT chunk_id, doc_id, title, context, url, text,
            1 - (embedding <=> $1::vector) AS score
     FROM chunks
     WHERE embedding_model = $2
     ORDER BY embedding <=> $1::vector
     LIMIT $3`,
    [`[${vector.join(",")}]`, EMBEDDING_MODEL, limit],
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
