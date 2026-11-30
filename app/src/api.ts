import type pg from "pg";
import { embedQuery, type Embedder } from "./embed";
import { search, type Filters, type SearchOutcome } from "./search";

export type SearchResponse =
  | ({ ok: true } & SearchOutcome)
  | { ok: false; status: 400 | 503; error: string };

export const DB_DOWN_MESSAGE = "The database is not reachable. Run 'make up'.";

class EmbedderDown extends Error {}

// Node and pg report an unreachable server through these codes; class 08 and
// 57P are Postgres connection and shutdown errors. Anything else is a bug and
// must stay a 500.
export function isConnectionError(err: unknown): boolean {
  const code = (err as { code?: unknown } | null)?.code;
  if (typeof code !== "string") return false;
  return (
    ["ECONNREFUSED", "ECONNRESET", "ENOTFOUND", "ETIMEDOUT"].includes(code) ||
    code.startsWith("08") ||
    code.startsWith("57P")
  );
}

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
  embed: Embedder = embedQuery,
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
  // Only the embed call is the embedding service; every other failure of
  // search() is the database.
  const guardedEmbed: Embedder = async (text) => {
    try {
      return await embed(text);
    } catch (err) {
      throw new EmbedderDown("embedding failed", { cause: err });
    }
  };
  try {
    return {
      ok: true,
      ...(await search(pool, query, { embed: guardedEmbed, filters })),
    };
  } catch (err) {
    if (err instanceof EmbedderDown) {
      return {
        ok: false,
        status: 503,
        error: "The embedding service (TEI) is not reachable. Run `make up`.",
      };
    }
    if (isConnectionError(err)) {
      return {
        ok: false,
        status: 503,
        error: DB_DOWN_MESSAGE,
      };
    }
    throw err;
  }
}
