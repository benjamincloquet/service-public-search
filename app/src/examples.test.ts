import assert from "node:assert/strict";
import test from "node:test";
import { EXAMPLES } from "./examples";
import { EMBEDDING_MODEL, EMBEDDING_SETTINGS } from "./embed";
import { cacheKey, loadQueryVectors } from "./query-cache";

test("every example has a cached query vector", async () => {
  const keys = new Set(
    (await loadQueryVectors()).map((e) =>
      cacheKey(e.model, e.settings, e.text),
    ),
  );
  for (const example of EXAMPLES)
    assert.ok(
      keys.has(cacheKey(EMBEDDING_MODEL, EMBEDDING_SETTINGS, example)),
      example,
    );
});
