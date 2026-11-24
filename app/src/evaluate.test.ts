import assert from "node:assert/strict";
import { test } from "node:test";
import { runEval, type EvalSearch, type Question } from "./evaluate";

const questions: Question[] = [
  { id: 1, kind: "direct", question: "passeport", expected: ["F1"] },
  { id: 2, kind: "direct", question: "permis", expected: ["F2"] },
  { id: 3, kind: "vague", question: "papiers", expected: ["F3", "F4"] },
  { id: 4, kind: "off-topic", question: "film", expected: [] },
  { id: 5, kind: "off-topic", question: "météo", expected: [] },
];

const answers: Record<string, { ids: string[]; topScore: number | null }> = {
  passeport: { ids: ["X", "F1"], topScore: 0.7 },
  permis: { ids: ["X", "Y"], topScore: 0.6 },
  papiers: { ids: ["F4"], topScore: 0.65 },
  film: { ids: [], topScore: 0.4 },
  météo: { ids: ["Z"], topScore: 0.55 },
};

const stub: EvalSearch = async (q) => ({
  results: answers[q].ids.map((docId) => ({ docId })),
  topScore: answers[q].topScore,
});

test("Hit rank is the 1-based position of the first expected document", async () => {
  const { results } = await runEval(stub, questions);
  assert.deepEqual(
    results.slice(0, 3).map((r) => [r.rank, r.passed]),
    [
      [2, true],
      [0, false],
      [1, true],
    ],
  );
});

test("Off-topic passes only when nothing is returned", async () => {
  const { offTopic, results } = await runEval(stub, questions);
  assert.deepEqual(offTopic, { passed: 1, total: 2 });
  assert.deepEqual(
    results.slice(3).map((r) => r.passed),
    [true, false],
  );
});

test("Hit-rate@5 counts on-topic questions only, with per-kind counts", async () => {
  const report = await runEval(stub, questions);
  assert.equal(report.hits, 2);
  assert.equal(report.total, 3);
  assert.ok(Math.abs(report.hitRate - 2 / 3) < 1e-9);
  assert.deepEqual(report.byKind.get("direct"), { hits: 1, total: 2 });
  assert.deepEqual(report.byKind.get("vague"), { hits: 1, total: 1 });
  assert.equal(report.byKind.has("off-topic"), false);
});

test("loaded counts questions with an expected document in the database", async () => {
  const report = await runEval(stub, questions, new Set(["F1", "F4"]));
  assert.deepEqual(report.loaded, { hits: 2, total: 2 });
});
