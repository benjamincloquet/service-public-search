import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { EMBEDDING_MODEL, EMBEDDING_SETTINGS, type Embedder } from "./embed";

// A plain path rather than new URL(..., import.meta.url): Next.js would try to bundle that as an asset.
export const QUERY_VECTORS_PATH = join(
  dirname(fileURLToPath(import.meta.url)),
  "../../fixtures/query-vectors.jsonl",
);

export type CacheEntry = {
  model: string;
  settings: string;
  text: string;
  vector: number[];
};

// Exact text: no trimming or case folding, so a changed question is a miss.
export function cacheKey(
  model: string,
  settings: string,
  text: string,
): string {
  return createHash("sha256")
    .update(JSON.stringify([model, settings, text]))
    .digest("hex");
}

export async function loadQueryVectors(
  path: string = QUERY_VECTORS_PATH,
): Promise<CacheEntry[]> {
  let raw: string;
  try {
    raw = await readFile(path, "utf8");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw err;
  }
  return raw
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line) as CacheEntry);
}

export function serializeQueryVectors(entries: CacheEntry[]): string {
  return entries.map((e) => JSON.stringify(e) + "\n").join("");
}

// A miss throws instead of calling TEI, so tests never depend on the model silently.
export function cachedEmbedder(
  entries: CacheEntry[],
  model = EMBEDDING_MODEL,
  settings = EMBEDDING_SETTINGS,
): Embedder {
  const byKey = new Map(
    entries.map((e) => [cacheKey(e.model, e.settings, e.text), e.vector]),
  );
  return async (text) => {
    const vector = byKey.get(cacheKey(model, settings, text));
    if (!vector) {
      throw new Error(
        `No cached query vector for ${JSON.stringify(text)}; run make query-vectors`,
      );
    }
    return vector;
  };
}
