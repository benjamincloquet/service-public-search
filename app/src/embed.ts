import { createHash } from "node:crypto";

const TEI_URL = process.env.TEI_URL ?? "http://localhost:8080";

export const EMBEDDING_MODEL = "BAAI/bge-m3";
export const EMBEDDING_DIMENSIONS = 1024;

// Anything besides the model name that changes the vector for a given text.
// Keep the revision in step with compose.yaml; a new value invalidates cached vectors.
export const EMBEDDING_SETTINGS =
  "revision=5617a9f61b028005a4858fdac845db406aefb181;normalize=true";

export type Embedder = (text: string) => Promise<number[]>;

export const embedQuery: Embedder = async (text) => {
  const res = await fetch(`${TEI_URL}/embed`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ inputs: text }),
  });
  if (!res.ok)
    throw new Error(`TEI /embed failed: ${res.status} ${await res.text()}`);
  const [vector] = (await res.json()) as number[][];
  return vector;
};

// Deterministic unit vector derived from the text: same text, same vector, and
// unrelated to meaning. Exercises the plumbing without a model.
export const fakeEmbedder: Embedder = async (text) => {
  const vector: number[] = [];
  for (let block = 0; vector.length < EMBEDDING_DIMENSIONS; block++) {
    const digest = createHash("sha256").update(`${block}:${text}`).digest();
    for (const byte of digest) vector.push(byte - 127.5);
  }
  vector.length = EMBEDDING_DIMENSIONS;
  const norm = Math.hypot(...vector);
  return vector.map((v) => v / norm);
};
