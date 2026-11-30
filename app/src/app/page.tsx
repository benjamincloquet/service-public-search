import { DB_DOWN_MESSAGE, isConnectionError } from "../api";
import { createPool, listThemes } from "../search";
import { SearchApp } from "./search-app";

export const dynamic = "force-dynamic";

const globalForPool = globalThis as unknown as {
  pool?: ReturnType<typeof createPool>;
};
const pool = (globalForPool.pool ??= createPool());

export default async function Page() {
  let themes: Awaited<ReturnType<typeof listThemes>> = [];
  let initialError: string | null = null;
  try {
    themes = await listThemes(pool);
  } catch (err) {
    if (!isConnectionError(err)) throw err;
    initialError = DB_DOWN_MESSAGE;
  }
  return <SearchApp themes={themes} initialError={initialError} />;
}
