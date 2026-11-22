import { readFile, writeFile } from "node:fs/promises";
import { EMBEDDING_MODEL, EMBEDDING_SETTINGS, embedQuery } from "./embed";
import {
  QUERY_VECTORS_PATH,
  cacheKey,
  loadQueryVectors,
  serializeQueryVectors,
  type CacheEntry,
} from "./query-cache";

const questions: { question: string }[] = JSON.parse(
  await readFile(new URL("../../eval/questions.json", import.meta.url), "utf8"),
);

const existing = new Map(
  (await loadQueryVectors()).map((e) => [
    cacheKey(e.model, e.settings, e.text),
    e,
  ]),
);

// Rebuilt from the current questions, so removed or reworded ones drop out.
const entries: CacheEntry[] = [];
let embedded = 0;
for (const { question } of questions) {
  const kept = existing.get(
    cacheKey(EMBEDDING_MODEL, EMBEDDING_SETTINGS, question),
  );
  if (kept) {
    entries.push(kept);
    continue;
  }
  entries.push({
    model: EMBEDDING_MODEL,
    settings: EMBEDDING_SETTINGS,
    text: question,
    vector: await embedQuery(question),
  });
  embedded++;
}

await writeFile(QUERY_VECTORS_PATH, serializeQueryVectors(entries));
console.log(`${entries.length} query vectors (${embedded} newly embedded)`);
