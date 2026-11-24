import { createPool, listThemes } from "../search";
import { SearchApp } from "./search-app";

export const dynamic = "force-dynamic";

const globalForPool = globalThis as unknown as {
  pool?: ReturnType<typeof createPool>;
};
const pool = (globalForPool.pool ??= createPool());

export default async function Page() {
  return <SearchApp themes={await listThemes(pool)} />;
}
