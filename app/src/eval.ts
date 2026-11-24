import { loadQuestions, runEval } from "./evaluate";
import { MIN_SCORE, createPool, search } from "./search";

const questions = await loadQuestions();
const pool = createPool();

try {
  const { rows } = await pool.query("SELECT DISTINCT doc_id FROM chunks");
  const loaded = new Set<string>(rows.map((r) => r.doc_id));
  const report = await runEval((q) => search(pool, q), questions, loaded);

  for (const {
    question: q,
    topScore,
    returned,
    rank,
    passed,
  } of report.results) {
    const top = topScore?.toFixed(3) ?? "n/a";
    const head = `#${q.id} [${q.kind}] top score ${top}`;
    if (q.expected.length === 0) {
      console.log(`${passed ? "pass" : "FAIL"}  ${head}  ${q.question}`);
    } else {
      console.log(
        `${passed ? " hit" : "MISS"}  ${head}  ${passed ? `rank ${rank}` : `top ${returned.join(",")}`}  ${q.question}`,
      );
    }
  }

  console.log();
  for (const [kind, k] of report.byKind)
    console.log(`${kind.padEnd(10)} ${k.hits}/${k.total}`);
  console.log(
    `hit rate@5 ${report.hits}/${report.total} = ${(100 * report.hitRate).toFixed(1)}%`,
  );
  console.log(
    `off-topic returns nothing (threshold ${MIN_SCORE}) ${report.offTopic.passed}/${report.offTopic.total}`,
  );
  console.log(
    `  of which questions with at least one expected document in the database: ${report.loaded.hits}/${report.loaded.total}`,
  );
} finally {
  await pool.end();
}
