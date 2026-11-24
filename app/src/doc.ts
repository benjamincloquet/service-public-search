import { createPool } from "./search";

const docId = process.argv[2]?.trim();
if (!docId) {
  console.error("Usage: npm run doc -- F1040");
  process.exit(1);
}

const pool = createPool();
try {
  // Every chunk of a document carries the same url.
  const { rows } = await pool.query<{ url: string }>(
    "SELECT url FROM chunks WHERE doc_id = $1 LIMIT 1",
    [docId],
  );
  if (rows.length === 0) {
    console.error(`No document with id ${docId}`);
    process.exitCode = 1;
  } else {
    console.log(rows[0].url);
  }
} finally {
  await pool.end();
}
