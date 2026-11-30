import assert from "node:assert/strict";
import { test } from "node:test";
import pg from "pg";
import { handleSearch } from "./api";
import { fakeEmbedder } from "./embed";

// Nothing listens on port 1, so connecting fails like a stopped container.
const deadPool = () =>
  new pg.Pool({ connectionString: "postgres://x:x@127.0.0.1:1/x" });

test("an unreachable database is a 503 naming the database", async () => {
  const pool = deadPool();
  try {
    const res = await handleSearch(pool, { query: "passeport" }, fakeEmbedder);
    assert.ok(!res.ok && res.status === 503);
    assert.match(res.error, /database/);
  } finally {
    await pool.end();
  }
});

test("an unreachable embedding service is a 503 naming TEI", async () => {
  const pool = deadPool();
  const down = async () => {
    throw new TypeError("fetch failed");
  };
  try {
    const res = await handleSearch(pool, { query: "passeport" }, down);
    assert.ok(!res.ok && res.status === 503);
    assert.match(res.error, /TEI/);
  } finally {
    await pool.end();
  }
});

test("a failure that is not a connection error is not hidden as a 503", async () => {
  const pool = {
    query: async () => {
      throw new Error("syntax error at or near SELEC");
    },
  } as unknown as pg.Pool;
  await assert.rejects(
    handleSearch(pool, { query: "passeport" }, fakeEmbedder),
    /syntax error/,
  );
});
