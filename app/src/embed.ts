const TEI_URL = process.env.TEI_URL ?? "http://localhost:8080";

export const EMBEDDING_MODEL = "BAAI/bge-m3";

export async function embedQuery(text: string): Promise<number[]> {
  const res = await fetch(`${TEI_URL}/embed`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ inputs: text }),
  });
  if (!res.ok) throw new Error(`TEI /embed failed: ${res.status} ${await res.text()}`);
  const [vector] = (await res.json()) as number[][];
  return vector;
}
