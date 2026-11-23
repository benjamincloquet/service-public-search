import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, test } from "node:test";
import { fakeEmbedder } from "./embed";
import { cachedEmbedder, loadQueryVectors } from "./query-cache";
import { handleSearch } from "./api";
import { EMBEDDING_MODEL } from "./embed";
import { search, type Filters } from "./search";
import { startTestDb, type TestDb } from "./test-db";

type Question = {
  id: number;
  kind: string;
  question: string;
  expected: string[];
};

let db: TestDb;
let questions: Question[];
let embed: ReturnType<typeof cachedEmbedder>;

before(
  async () => {
    questions = JSON.parse(
      await readFile(
        new URL("../../eval/questions.json", import.meta.url),
        "utf8",
      ),
    );
    embed = cachedEmbedder(await loadQueryVectors());
    db = await startTestDb();
  },
  { timeout: 120_000 },
);

after(async () => {
  await db?.stop();
});

test("fixture is loaded", async () => {
  const { rows } = await db.pool.query(
    "SELECT count(*)::int AS chunks, count(DISTINCT doc_id)::int AS documents FROM chunks",
  );
  assert.ok(
    rows[0].chunks >= 200 && rows[0].chunks <= 500,
    `chunks: ${rows[0].chunks}`,
  );
  assert.ok(rows[0].documents > 20);
});

test("results come back best-first with cosine scores", async () => {
  const { results, topScore } = await search(db.pool, questions[0].question, {
    embed,
  });
  assert.ok(results.length > 0);
  assert.equal(topScore, results[0].score);
  for (let i = 1; i < results.length; i++)
    assert.ok(results[i - 1].score >= results[i].score);
  assert.ok(results.every((h) => h.score <= 1 && h.score > -1));
});

test("search returns at most 5 results, one per document", async () => {
  for (const q of questions) {
    const { results } = await search(db.pool, q.question, { embed });
    assert.ok(results.length <= 5, q.question);
    assert.equal(
      new Set(results.map((g) => g.docId)).size,
      results.length,
      q.question,
    );
  }
});

test("each result is its document's best-scoring chunk", async () => {
  const q = questions[0].question;
  const vector = await embed(q);
  const { results } = await search(db.pool, q, { embed });
  for (const result of results) {
    const { rows } = await db.pool.query(
      `SELECT max(1 - (embedding <=> $1::vector)) AS best
       FROM chunks WHERE doc_id = $2 AND embedding_model = $3`,
      [`[${vector.join(",")}]`, result.docId, EMBEDDING_MODEL],
    );
    assert.ok(Math.abs(result.score - Number(rows[0].best)) < 1e-9);
  }
});

test("every on-topic eval question finds an expected document in the top 5", async () => {
  // Fixture scores are inflated (few distractors): this proves the plumbing works,
  // not that search quality is good.
  for (const q of questions.filter((q) => q.expected.length > 0)) {
    const { results } = await search(db.pool, q.question, { embed });
    assert.ok(
      results.some((g) => q.expected.includes(g.docId)),
      `#${q.id} ${q.question}: got ${results.map((g) => g.docId).join(",")}`,
    );
  }
});

test("search only compares vectors from the current embedding model", async () => {
  await db.pool.query("UPDATE chunks SET embedding_model = 'other-model'");
  try {
    const outcome = await search(db.pool, questions[0].question, { embed });
    assert.equal(outcome.empty, "nothing-matches-filters");
  } finally {
    await db.pool.query("UPDATE chunks SET embedding_model = 'BAAI/bge-m3'");
  }
});

test("a different query gives a different ranking (fake embedder)", async () => {
  const options = { embed: fakeEmbedder, minScore: -1 };
  const a = await search(db.pool, "alpha", options);
  const b = await search(db.pool, "beta", options);
  assert.equal(a.results.length, 5);
  assert.notDeepEqual(
    a.results.map((h) => h.chunkId),
    b.results.map((h) => h.chunkId),
  );
});

test("filters are applied in SQL: a filtered search still returns a full page", async () => {
  const { rows } = await db.pool.query(
    `SELECT theme[1] AS theme FROM chunks WHERE cardinality(theme) > 0
     GROUP BY theme[1] ORDER BY count(DISTINCT doc_id) DESC LIMIT 1`,
  );
  const theme = rows[0].theme as string;
  const { results } = await search(db.pool, questions[0].question, {
    embed,
    filters: { theme: [theme] },
    minScore: -1,
  });
  // Post-filtering the unfiltered top 20 chunks would usually leave fewer than 5 documents.
  assert.equal(results.length, 5);
  const { rows: matching } = await db.pool.query(
    "SELECT count(*)::int AS n FROM chunks WHERE chunk_id = ANY($1) AND theme && $2::text[]",
    [results.map((h) => h.chunkId), [theme]],
  );
  assert.equal(matching[0].n, 5);
});

test("handleSearch validates input and applies filters", async () => {
  const q = questions[0].question;
  assert.deepEqual(await handleSearch(db.pool, {}, embed), {
    ok: false,
    status: 400,
    error: "query is required",
  });
  assert.equal(
    (await handleSearch(db.pool, { query: q, theme: "Logement" }, embed)).ok,
    false,
  );
  const none = await handleSearch(
    db.pool,
    { query: q, audience: ["no-such-audience"] },
    embed,
  );
  assert.deepEqual(none, {
    ok: true,
    results: [],
    topScore: null,
    empty: "nothing-matches-filters",
  });
  const all = await handleSearch(db.pool, { query: q }, embed);
  assert.ok(all.ok && all.results.length > 0 && all.results.length <= 5);
});

test("off-topic questions return nothing, on-topic ones return documents", async () => {
  for (const q of questions) {
    const { results } = await search(db.pool, q.question, { embed });
    if (q.expected.length === 0) assert.deepEqual(results, [], q.question);
    else assert.ok(results.length > 0, q.question);
  }
});

test("no good matches and a filter matching nothing are told apart", async () => {
  const q = questions[0].question;
  const found = await search(db.pool, q, { embed });
  assert.ok(found.empty === null);

  // Same query, threshold just above the best score: chunks exist but none is good enough.
  const weak = await search(db.pool, q, {
    embed,
    minScore: found.topScore + 1e-6,
  });
  assert.equal(weak.empty, "no-good-matches");
  assert.deepEqual(weak.results, []);
  assert.equal(weak.topScore, found.topScore);

  const filtered = await search(db.pool, q, {
    embed,
    filters: { theme: ["no-such-theme"] },
  });
  assert.equal(filtered.empty, "nothing-matches-filters");
  assert.deepEqual(filtered.results, []);
  assert.equal(filtered.topScore, null);
});

test("the threshold looks at the best document only", async () => {
  const q = questions[0].question;
  const { results } = await search(db.pool, q, { embed });
  assert.ok(results.length > 1 && results[1].score < results[0].score);
  const atBest = await search(db.pool, q, {
    embed,
    minScore: results[0].score,
  });
  assert.equal(atBest.results.length, results.length);
});

test("every result satisfies the active filters", async () => {
  const { rows: audiences } = await db.pool.query(
    "SELECT DISTINCT unnest(audience) AS v FROM chunks",
  );
  const { rows: themes } = await db.pool.query(
    "SELECT DISTINCT unnest(theme) AS v FROM chunks",
  );
  const audienceValues = audiences.map((r) => r.v as string);
  const themeValues = themes.map((r) => r.v as string);
  assert.ok(audienceValues.length >= 2 && themeValues.length >= 5);

  const filterSets: Filters[] = [
    ...audienceValues.map((a) => ({ audience: [a] })),
    ...themeValues.map((t) => ({ theme: [t] })),
    { theme: themeValues.slice(0, 2) },
    { audience: [audienceValues[0]], theme: [themeValues[0]] },
  ];

  let checked = 0;
  for (const filters of filterSets) {
    for (const q of questions) {
      // Cosine scores are above -1: no threshold, so weak matches are checked too.
      const { results: documents } = await search(db.pool, q.question, {
        embed,
        filters,
        minScore: -1,
      });
      if (documents.length === 0) continue;
      const { rows } = await db.pool.query(
        `SELECT count(*)::int AS n FROM chunks
         WHERE chunk_id = ANY($1)
           AND ($2::text[] = '{}' OR audience && $2::text[])
           AND ($3::text[] = '{}' OR theme && $3::text[])`,
        [
          documents.map((g) => g.chunkId),
          filters.audience ?? [],
          filters.theme ?? [],
        ],
      );
      assert.equal(
        rows[0].n,
        documents.length,
        `${JSON.stringify(filters)} ${q.question}`,
      );
      checked += documents.length;
    }
  }
  assert.ok(checked > 0);
});

test("a filter that matches nothing gives the empty state", async () => {
  for (const q of questions) {
    for (const filters of [
      { theme: ["no-such-theme"] },
      { audience: ["no-such-audience"] },
      { audience: ["Particuliers"], theme: ["no-such-theme"] },
    ]) {
      const expected = {
        results: [],
        topScore: null,
        empty: "nothing-matches-filters",
      };
      assert.deepEqual(
        await search(db.pool, q.question, { embed, filters }),
        expected,
      );
      assert.deepEqual(
        await handleSearch(db.pool, { query: q.question, ...filters }, embed),
        { ok: true, ...expected },
      );
    }
  }
});
