import { readFile } from "node:fs/promises";
import {
  MIN_SCORE,
  applyThreshold,
  createPool,
  searchDocuments,
} from "./search";

type Question = {
  id: number;
  kind: string;
  question: string;
  expected: string[];
};

const questions: Question[] = JSON.parse(
  await readFile(new URL("../../eval/questions.json", import.meta.url), "utf8"),
);

const pool = createPool();
const byKind = new Map<string, { hits: number; total: number }>();
let hits = 0;
let total = 0;
let loadedHits = 0;
let loadedTotal = 0;
const offTopic = { passed: 0, total: 0 };

try {
  // The sample holds only part of the dataset, so some expected documents may be
  // missing from the database. Those questions cannot hit whatever the search does.
  const { rows } = await pool.query("SELECT DISTINCT doc_id FROM chunks");
  const loaded = new Set<string>(rows.map((r) => r.doc_id));

  for (const q of questions) {
    // Search without the threshold to see the raw top score, then apply it.
    const raw = await searchDocuments(
      pool,
      q.question,
      undefined,
      {},
      -Infinity,
    );
    const top = raw[0]?.score.toFixed(3) ?? "n/a";
    const results = applyThreshold(raw);

    // Off-topic questions have no expected document: they pass when nothing is returned.
    if (q.expected.length === 0) {
      const pass = results.length === 0;
      offTopic.total++;
      if (pass) offTopic.passed++;
      console.log(
        `${pass ? "pass" : "FAIL"}  #${q.id} [${q.kind}] top score ${top}  ${q.question}`,
      );
      continue;
    }

    const rank = results.findIndex((r) => q.expected.includes(r.docId)) + 1;
    const hit = rank > 0;
    console.log(
      `${hit ? " hit" : "MISS"}  #${q.id} [${q.kind}] ${hit ? `rank ${rank}` : `top ${results.map((r) => r.docId).join(",")}`}  ${q.question}`,
    );

    total++;
    if (hit) hits++;
    if (q.expected.some((id) => loaded.has(id))) {
      loadedTotal++;
      if (hit) loadedHits++;
    }
    const k = byKind.get(q.kind) ?? { hits: 0, total: 0 };
    k.total++;
    if (hit) k.hits++;
    byKind.set(q.kind, k);
  }
} finally {
  await pool.end();
}

console.log();
for (const [kind, k] of byKind)
  console.log(`${kind.padEnd(10)} ${k.hits}/${k.total}`);
console.log(
  `hit rate@5 ${hits}/${total} = ${((100 * hits) / total).toFixed(1)}%`,
);
console.log(
  `off-topic returns nothing (threshold ${MIN_SCORE}) ${offTopic.passed}/${offTopic.total}`,
);
console.log(
  `  of which questions with at least one expected document in the database: ${loadedHits}/${loadedTotal}`,
);
