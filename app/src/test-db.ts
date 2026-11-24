import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { readdir, readFile } from "node:fs/promises";
import pg from "pg";

const MIGRATIONS = new URL("../../db/migrations/", import.meta.url);
const INGEST = fileURLToPath(new URL("../../ingest/", import.meta.url));
// Same image as compose.yaml.
const IMAGE = "pgvector/pgvector:0.8.0-pg17";

export type TestDb = {
  pool: pg.Pool;
  url: string;
  stop: () => Promise<void>;
};

const docker = (...args: string[]) =>
  execFileSync("docker", args, { encoding: "utf8" }).trim();

// Starts a throwaway Postgres on a random local port, applies db/migrations and
// loads the fixture. Independent of the dev database from `make up`.
export async function startTestDb(): Promise<TestDb> {
  const id = docker(
    "run",
    "-d",
    "--rm",
    "-e",
    "POSTGRES_PASSWORD=test",
    "-p",
    "127.0.0.1::5432",
    IMAGE,
  );
  const stop = async () => {
    docker("rm", "-f", id);
  };

  try {
    const port = docker("port", id, "5432/tcp").split("\n")[0].split(":").pop();
    const url = `postgres://postgres:test@127.0.0.1:${port}/postgres`;
    const pool = new pg.Pool({ connectionString: url });
    await waitUntilReady(pool);
    await applyMigrations(pool);
    loadFixture(url);
    return {
      pool,
      url,
      stop: async () => {
        await pool.end();
        await stop();
      },
    };
  } catch (err) {
    await stop();
    throw err;
  }
}

// The image restarts Postgres once during init, so one successful query is not enough
// to prove it stays up; require a few in a row.
async function waitUntilReady(pool: pg.Pool): Promise<void> {
  let streak = 0;
  for (let attempt = 0; attempt < 120; attempt++) {
    try {
      await pool.query("SELECT 1");
      if (++streak === 3) return;
    } catch {
      streak = 0;
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("Test Postgres did not become ready");
}

async function applyMigrations(pool: pg.Pool): Promise<void> {
  const files = (await readdir(MIGRATIONS))
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const file of files) {
    await pool.query(await readFile(new URL(file, MIGRATIONS), "utf8"));
  }
}

// Same upsert as real ingestion; the column list lives in ingest/ingest.py.
function loadFixture(url: string): void {
  execFileSync("uv", ["run", "python", "load_fixture.py", "--dsn", url], {
    cwd: INGEST,
    stdio: ["ignore", "ignore", "inherit"],
  });
}
