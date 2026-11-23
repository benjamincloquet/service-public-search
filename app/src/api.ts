import type pg from "pg";
import type { Embedder } from "./embed";
import { searchDocuments, type ChunkHit, type Filters } from "./search";

export type SearchResponse =
  { ok: true; results: ChunkHit[] } | { ok: false; status: 400; error: string };

const MAX_QUERY_LENGTH = 500;

function stringList(value: unknown): string[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value) || !value.every((v) => typeof v === "string"))
    return null;
  return value.filter((v) => v.trim() !== "");
}

// Framework-free so tests can call it without Next.js.
export async function handleSearch(
  pool: pg.Pool,
  body: unknown,
  embed?: Embedder,
): Promise<SearchResponse> {
  const input = (body ?? {}) as Record<string, unknown>;
  const query = typeof input.query === "string" ? input.query.trim() : "";
  if (!query) return { ok: false, status: 400, error: "query is required" };
  if (query.length > MAX_QUERY_LENGTH) {
    return {
      ok: false,
      status: 400,
      error: `query is longer than ${MAX_QUERY_LENGTH} characters`,
    };
  }
  const audience = stringList(input.audience);
  const theme = stringList(input.theme);
  if (!audience || !theme) {
    return {
      ok: false,
      status: 400,
      error: "audience and theme must be arrays of strings",
    };
  }
  const filters: Filters = { audience, theme };
  return {
    ok: true,
    results: await searchDocuments(pool, query, embed, filters),
  };
}
