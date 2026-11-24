import { spawn } from "node:child_process";
import { startTestDb } from "../src/test-db";

const PORT = process.env.E2E_PORT ?? "3100";

// Next.js on a throwaway fixture database, answering from cached query vectors.
const db = await startTestDb();
const next = spawn("npx", ["next", "dev", "--port", PORT], {
  stdio: "inherit",
  env: {
    ...process.env,
    DATABASE_URL: db.url,
    SEARCH_EMBEDDER: "cached",
    NEXT_DIST_DIR: ".next-e2e",
  },
});

let stopping = false;
async function stop(code: number) {
  if (stopping) return;
  stopping = true;
  next.kill();
  await db.stop();
  process.exit(code);
}
process.on("SIGINT", () => void stop(0));
process.on("SIGTERM", () => void stop(0));
next.on("exit", (code) => void stop(code ?? 1));
