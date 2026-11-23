import { createPool, search } from "./search";

const args = process.argv.slice(2);
const query = args.join(" ").trim();
if (!query) {
  console.error(
    'Usage: npm run search -- "Comment renouveler mon passeport ?"',
  );
  process.exit(1);
}

const pool = createPool();
try {
  const outcome = await search(pool, query);
  if (outcome.empty) {
    console.log(
      `No results (${outcome.empty}, top score ${outcome.topScore?.toFixed(3) ?? "n/a"})`,
    );
  }
  for (const hit of outcome.results) {
    const section = hit.context.length ? ` > ${hit.context.join(" > ")}` : "";
    const snippet = hit.text.replace(/\s+/g, " ").slice(0, 160);
    console.log(
      `${hit.score.toFixed(3)}  ${hit.docId}  ${hit.title}${section}`,
    );
    console.log(`       ${snippet}…`);
  }
} finally {
  await pool.end();
}
