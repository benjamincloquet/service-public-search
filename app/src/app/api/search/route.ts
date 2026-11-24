import { handleSearch } from "../../../api";
import { createPool } from "../../../search";

// One pool per server process, kept across dev hot reloads.
const globalForPool = globalThis as unknown as {
  pool?: ReturnType<typeof createPool>;
};
const pool = (globalForPool.pool ??= createPool());

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "body must be JSON" }, { status: 400 });
  }
  const result = await handleSearch(pool, body);
  if (!result.ok)
    return Response.json({ error: result.error }, { status: result.status });
  return Response.json({ results: result.results, empty: result.empty });
}
