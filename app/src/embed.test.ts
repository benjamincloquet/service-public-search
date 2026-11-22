import assert from "node:assert/strict";
import { test } from "node:test";
import {
  EMBEDDING_DIMENSIONS,
  EMBEDDING_MODEL,
  EMBEDDING_SETTINGS,
  fakeEmbedder,
} from "./embed";
import { cacheKey, cachedEmbedder, loadQueryVectors } from "./query-cache";

test("fake embedder is deterministic, unit length, and text-dependent", async () => {
  const a = await fakeEmbedder("passeport");
  assert.equal(a.length, EMBEDDING_DIMENSIONS);
  assert.deepEqual(a, await fakeEmbedder("passeport"));
  assert.notDeepEqual(a, await fakeEmbedder("Passeport"));
  assert.ok(Math.abs(Math.hypot(...a) - 1) < 1e-9);
});

test("cache key depends on model, settings and exact text", () => {
  const base = cacheKey("m", "s", "text");
  assert.equal(base, cacheKey("m", "s", "text"));
  assert.notEqual(base, cacheKey("m2", "s", "text"));
  assert.notEqual(base, cacheKey("m", "s2", "text"));
  assert.notEqual(base, cacheKey("m", "s", "text "));
  assert.notEqual(base, cacheKey("m", "s", "Text"));
});

test("cached embedder returns hits and throws on a miss", async () => {
  const vector = [1, 0, 0];
  const entries = [
    { model: EMBEDDING_MODEL, settings: EMBEDDING_SETTINGS, text: "q", vector },
  ];
  assert.deepEqual(await cachedEmbedder(entries)("q"), vector);
  await assert.rejects(cachedEmbedder(entries)("q "), /No cached query vector/);
  await assert.rejects(
    cachedEmbedder(entries, EMBEDDING_MODEL, "other")("q"),
    /No cached/,
  );
});

test("committed cache covers every eval question", async () => {
  const { readFile } = await import("node:fs/promises");
  const questions: { question: string }[] = JSON.parse(
    await readFile(
      new URL("../../eval/questions.json", import.meta.url),
      "utf8",
    ),
  );
  const embed = cachedEmbedder(await loadQueryVectors());
  for (const { question } of questions) {
    assert.equal((await embed(question)).length, EMBEDDING_DIMENSIONS);
  }
});
