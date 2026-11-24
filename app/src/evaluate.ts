import { readFile } from "node:fs/promises";

export type Question = {
  id: number;
  kind: string;
  question: string;
  // Empty for off-topic questions, which pass when nothing is returned.
  expected: string[];
};

export type EvalSearch = (
  query: string,
) => Promise<{ results: { docId: string }[]; topScore: number | null }>;

export type QuestionResult = {
  question: Question;
  topScore: number | null;
  returned: string[];
  // 1-based position of the first expected document; 0 when missing. Unused for off-topic.
  rank: number;
  passed: boolean;
};

export type EvalReport = {
  results: QuestionResult[];
  byKind: Map<string, { hits: number; total: number }>;
  hits: number;
  total: number;
  hitRate: number;
  offTopic: { passed: number; total: number };
  // Hits among questions with at least one expected document in `loaded`.
  loaded: { hits: number; total: number };
};

export async function loadQuestions(): Promise<Question[]> {
  return JSON.parse(
    await readFile(
      new URL("../../eval/questions.json", import.meta.url),
      "utf8",
    ),
  );
}

// The sample holds only part of the dataset, so `loaded` lets the report separate
// questions whose expected documents are missing from the database.
export async function runEval(
  search: EvalSearch,
  questions: Question[],
  loaded: Set<string> = new Set(),
): Promise<EvalReport> {
  const report: EvalReport = {
    results: [],
    byKind: new Map(),
    hits: 0,
    total: 0,
    hitRate: 0,
    offTopic: { passed: 0, total: 0 },
    loaded: { hits: 0, total: 0 },
  };

  for (const question of questions) {
    const { results, topScore } = await search(question.question);
    const returned = results.map((r) => r.docId);

    if (question.expected.length === 0) {
      const passed = returned.length === 0;
      report.offTopic.total++;
      if (passed) report.offTopic.passed++;
      report.results.push({ question, topScore, returned, rank: 0, passed });
      continue;
    }

    const rank = returned.findIndex((id) => question.expected.includes(id)) + 1;
    const passed = rank > 0;
    report.results.push({ question, topScore, returned, rank, passed });

    report.total++;
    if (passed) report.hits++;
    if (question.expected.some((id) => loaded.has(id))) {
      report.loaded.total++;
      if (passed) report.loaded.hits++;
    }
    const k = report.byKind.get(question.kind) ?? { hits: 0, total: 0 };
    k.total++;
    if (passed) k.hits++;
    report.byKind.set(question.kind, k);
  }

  report.hitRate = report.total === 0 ? 0 : report.hits / report.total;
  return report;
}
