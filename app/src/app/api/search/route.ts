import { handleSearch } from "../../../api";
import { cachedEmbedder, loadQueryVectors } from "../../../query-cache";
import { createPool } from "../../../search";

// One pool per server process, kept across dev hot reloads.
const globalForPool = globalThis as unknown as {
  pool?: ReturnType<typeof createPool>;
};
const pool = (globalForPool.pool ??= createPool());

// Browser tests set this to answer from the cached query vectors instead of TEI.
const embed =
  process.env.SEARCH_EMBEDDER === "cached"
    ? loadQueryVectors().then(cachedEmbedder)
    : undefined;

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "body must be JSON" }, { status: 400 });
  }
  let result;
  try {
    result = await handleSearch(pool, body, await embed);
  } catch (err) {
    console.error(err);
    return Response.json({ error: "Internal error" }, { status: 500 });
  }
  if (!result.ok)
    return Response.json({ error: result.error }, { status: result.status });
  return Response.json({ results: result.results, empty: result.empty });
}
