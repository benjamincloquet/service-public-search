import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, test } from "node:test";
import { fakeEmbedder } from "./embed";
import { cachedEmbedder, loadQueryVectors } from "./query-cache";
import { handleSearch } from "./api";
import {
  applyThreshold,
  searchChunks,
  searchDocuments,
  type ChunkHit,
  type Filters,
} from "./search";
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

test("chunks come back best-first, limited, with cosine scores", async () => {
  const hits = await searchChunks(db.pool, questions[0].question, 20, embed);
  assert.equal(hits.length, 20);
  for (let i = 1; i < hits.length; i++)
    assert.ok(hits[i - 1].score >= hits[i].score);
  assert.ok(hits.every((h) => h.score <= 1 && h.score > -1));
});

test("document search returns at most 5 results, one per document", async () => {
  for (const q of questions) {
    const documents = await searchDocuments(db.pool, q.question, embed);
    assert.ok(documents.length <= 5, q.question);
    assert.equal(
      new Set(documents.map((g) => g.docId)).size,
      documents.length,
      q.question,
    );
  }
});

test("each document result is its best-scoring chunk", async () => {
  const q = questions[0].question;
  const chunks = await searchChunks(db.pool, q, 20, embed);
  for (const document of await searchDocuments(db.pool, q, embed)) {
    const best = Math.max(
      ...chunks.filter((c) => c.docId === document.docId).map((c) => c.score),
    );
    assert.equal(document.score, best);
  }
});

test("every on-topic eval question finds an expected document in the top 5", async () => {
  // Fixture scores are inflated (few distractors): this proves the plumbing works,
  // not that search quality is good.
  for (const q of questions.filter((q) => q.expected.length > 0)) {
    const documents = await searchDocuments(db.pool, q.question, embed);
    assert.ok(
      documents.some((g) => q.expected.includes(g.docId)),
      `#${q.id} ${q.question}: got ${documents.map((g) => g.docId).join(",")}`,
    );
  }
});

test("search only compares vectors from the current embedding model", async () => {
  await db.pool.query("UPDATE chunks SET embedding_model = 'other-model'");
  try {
    assert.deepEqual(
      await searchChunks(db.pool, questions[0].question, 20, embed),
      [],
    );
  } finally {
    await db.pool.query("UPDATE chunks SET embedding_model = 'BAAI/bge-m3'");
  }
});

test("a different query gives a different ranking (fake embedder)", async () => {
  const a = await searchChunks(db.pool, "alpha", 5, fakeEmbedder);
  const b = await searchChunks(db.pool, "beta", 5, fakeEmbedder);
  assert.equal(a.length, 5);
  assert.notDeepEqual(
    a.map((h) => h.chunkId),
    b.map((h) => h.chunkId),
  );
});

test("filters are applied in SQL: a filtered search still returns a full page of chunks", async () => {
  const { rows } = await db.pool.query(
    `SELECT theme[1] AS theme FROM chunks WHERE cardinality(theme) > 0
     GROUP BY theme[1] ORDER BY count(*) DESC LIMIT 1`,
  );
  const theme = rows[0].theme as string;
  const hits = await searchChunks(db.pool, questions[0].question, 20, embed, {
    theme: [theme],
  });
  // Post-filtering the unfiltered top 20 would usually leave fewer than 20.
  assert.equal(hits.length, 20);
  const ids = hits.map((h) => h.chunkId);
  const { rows: matching } = await db.pool.query(
    "SELECT count(*)::int AS n FROM chunks WHERE chunk_id = ANY($1) AND theme && $2::text[]",
    [ids, [theme]],
  );
  assert.equal(matching[0].n, 20);
});

test("a filter that matches nothing returns no chunks", async () => {
  const hits = await searchChunks(db.pool, questions[0].question, 20, embed, {
    theme: ["no-such-theme"],
  });
  assert.deepEqual(hits, []);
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
  assert.deepEqual(none, { ok: true, results: [] });
  const all = await handleSearch(db.pool, { query: q }, embed);
  assert.ok(all.ok && all.results.length > 0 && all.results.length <= 5);
});

test("off-topic questions return nothing, on-topic ones return documents", async () => {
  for (const q of questions) {
    const documents = await searchDocuments(db.pool, q.question, embed);
    if (q.expected.length === 0) assert.deepEqual(documents, [], q.question);
    else assert.ok(documents.length > 0, q.question);
  }
});

test("the threshold looks at the best document only", () => {
  const hit = (score: number) => ({ score }) as ChunkHit;
  assert.deepEqual(applyThreshold([], 0.5), []);
  assert.deepEqual(applyThreshold([hit(0.49), hit(0.3)], 0.5), []);
  assert.equal(applyThreshold([hit(0.5), hit(0.3)], 0.5).length, 2);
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
      // No threshold: we want results to check even for weak matches.
      const documents = await searchDocuments(
        db.pool,
        q.question,
        embed,
        filters,
        -Infinity,
      );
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
      assert.deepEqual(
        await searchDocuments(db.pool, q.question, embed, filters, -Infinity),
        [],
      );
      assert.deepEqual(
        await handleSearch(db.pool, { query: q.question, ...filters }, embed),
        { ok: true, results: [] },
      );
    }
  }
});
