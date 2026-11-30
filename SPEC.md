# SPEC: Semantic search over Service-Public.fr documents

A practice project: a French-language search box that returns the top 5 relevant documents, with optional hard filters. Solo project, built to learn retrieval, filtering and evaluation. Keep this file to one page and update it as decisions change.

## Goal
Type a question in everyday French, get up to 5 documents from Service-Public.fr, one result per document, each linking to the original article. No chat, no streaming, no answer generation.

## Scope
- In: semantic search, optional `audience` and `theme` filters, "no good matches" state, eval set, Docker-based setup.
- Out (v1): chat, auth, multi-language UI, deployment.
- Later: English queries over French results, as a separate group of eval questions to measure the cross-language cost.

## Data
- Dataset: `AgentPublic/service-public` on Hugging Face. Biweekly dated snapshots; one is a single ~190 MB Parquet file (~36,100 chunks, 3,572 documents, 23 distinct themes). Etalab 2.0 licence. Credit Service-Public.fr / DILA when published.
- Columns used: `chunk_id`, `doc_id`, `title`, `surtitle`, `theme`, `audience`, `context`, `text`, `introduction`, `url`, `chunk_text`, `chunk_xxh64`, `embeddings_bge-m3`.
- Vectors are stored as strings and must be parsed into float arrays.
- Not in git: the data is downloaded by a script into a gitignored folder. Postgres data lives in a Docker volume.
- Checked on the `-latest` snapshot downloaded 2026-11-22: `theme` is multi-valued, a comma-joined string with repeats (`Logement, Logement, Baux`); a document can have up to 9 distinct themes (31% have 2 or more), and 8 documents have none. `audience` is `Particuliers`, `Professionnels` or `Particuliers, Professionnels` (105 documents). Both are constant per document. Ingestion splits and deduplicates them into `text[]`.
- `context` is a list of section titles (empty for 3,821 chunks). Extra columns exist (`chunk_index`, `source`, `related_questions`, `web_services`); `surtitle` is one of 3 kinds (Fiche pratique, Question-réponse, Comment faire si...).
- Updates: a new snapshot folder about every two weeks (`data/service-public-YYYYMMDD/`, plus `-latest`). The download script pins one dated snapshot.

## Embeddings
- Model: `BAAI/bge-m3`, 1024 dimensions, no query prefix needed. Queries must use this same model as the dataset.
- Distance: cosine (`<=>` in pgvector).
- Record the model name next to the vectors in the database so a mismatch is detectable.

## Search behavior
1. Embed the query with bge-m3 (query-time, inside the API path).
2. Apply filters inside the SQL query (`WHERE` plus vector ordering), never after fetching results.
3. Over-fetch (about 20 chunks), keep the best chunk per `doc_id`, return the top 5.
4. If the best score is below a threshold, return "no good matches". The threshold is 0.5 (cosine similarity of the best document), checked on the full dataset: plain off-topic questions top out at 0.48, on-topic ones start at 0.64 (vague ones down to 0.58). Off-topic questions that sound administrative (another country's VAT) score 0.55 to 0.65 and are not caught.
5. No filter selected means search all audiences and themes.
6. If Postgres or TEI is unreachable, the API answers 503 with a message naming the service, and the UI shows it. Other failures stay a plain 500.

## Filters
- `audience` and `theme`: both optional, nothing selected by default. A document matches when its array overlaps the selection (`&&`), so a document tagged `Logement` and `Baux` shows under either.
- If a filter is active and nothing good matches, say "no good matches in this theme" and offer a "search all themes" button. Never widen the search silently.
- Invariant (tested): every returned result satisfies the active filters.

## Results UI
- Look: Japanese stationery (washi background, sumi text, ai-iro primary, sakura hover/selected, matcha audience badge), light theme only, shadcn components on Tailwind, palette as CSS variables in `globals.css`.
- Search box with an audience toggle group beside it; themes in a searchable multi-select dropdown, selection shown as removable chips. Changing a filter re-runs the search once the box has text; no search-as-you-type.
- Onboarding (hidden once results or an error show): a one-line description and clickable example questions from `app/src/examples.ts`. A click fills the box and searches with the current filters. Every example needs a cached query vector (tested).
- Each card shows: title (link, new tab), `surtitle` and `theme` as a breadcrumb, the section path from `context`, a snippet of the matched `text`, and an audience badge.

## Quality and eval
- About 20 French questions with expected `doc_id`s (a list of acceptable documents per question), written after inspecting the data, plus 3 to 5 off-topic questions that must return no results.
- Metric: hit rate at 5 (is an expected document in the top 5, after the one-per-document collapse). Baseline first, target set from the baseline.
- Seed questions:
  1. Comment renouveler mon passeport ?
  2. Où déclarer mes impôts ?
  3. Quels sont mes droits en tant que locataire ? (vague: several acceptable documents)
  4. Mon propriétaire ne me rend pas ma caution, que faire ? (tricky: wording differs from the document)
  5. Quelle est la meilleure recette de tarte aux pommes ? (off-topic: expect no results)
- The eval runner is TypeScript and calls the same search function as the app. One command runs it and prints the score.

## Testing
Three layers, all run locally for v1 (CI can come later). The full-dataset eval above stays a manual run.

**Layer 2: integration tests on a fixture**
- A small committed fixture: about 200 to 500 chunks chosen on purpose. It includes the documents the eval questions expect, plus look-alike distractors, so the tests are not trivially easy.
- The fixture stores the vectors, so loading it needs no embedding model.
- Tests run the real search code against a throwaway Postgres + pgvector container loaded with the fixture.
- Query vectors: precomputed and cached for the eval and test questions (keyed by model name, settings and exact text), with a fake embedder available for plumbing tests.
- What these tests cover: filters applied inside the SQL, the filter invariant (every result satisfies the active filters), one result per document, the no-match threshold, and the empty state when a filter matches nothing.
- Limit: scores on the fixture are inflated (few distractors). They prove the code works, not that search quality is good. Quality is only measured by the full-dataset eval.

**Playwright (local only)**
- A handful of browser tests against the running app plus the fixture database.
- Cases: type a query and see up to 5 cards with the expected fields; pick a filter and see only matching results; an off-topic query shows "no good matches"; a filtered query with no good matches shows the "search all themes" button.
- Kept few on purpose: they are slow, and they prove the pieces connect rather than test logic.

## Stack
- Next.js and TypeScript for the UI and API route, Tailwind and shadcn/ui for styling.
- Postgres with pgvector, run in Docker Compose.
- bge-m3 served as its own service by a TEI container (Hugging Face Text Embeddings Inference), called over HTTP from the API route: send the query text, get back a 1024-number vector. Runs on CPU (enough for one short query at a time). Weights stored in a Docker volume so they are not re-downloaded, model version pinned.
- TEI support is tagged on the bge-m3 model page but not yet tested. Milestone 1 includes a smoke test: start the container, embed one French sentence, confirm a 1024-number vector comes back. Fallbacks if it fails: a small Python service using sentence-transformers.
- Ingestion in Python: a short script that reads the Parquet files, parses the vectors, and loads Postgres. Supports a sample mode (first 5,000 rows) for fast development. Re-runs skip unchanged chunks using `chunk_xxh64`.

## Milestones
0. TEI smoke test first (start the container, embed one French sentence, confirm 1024 numbers), with a go/no-go recorded in its issue. If no-go, switch to the sentence-transformers fallback and update the Stack section before continuing.
1. Docker Compose with Postgres, pgvector and the TEI container, plus sample-mode data load.
2. Command-line vector search against the sample.
3. Eval set and hit-rate script, plus the fixture and integration tests.
4. API route with filters, collapse by document, and the no-match threshold.
5. Search UI, plus the Playwright tests.

## Definition of done (v1)
1. Ingestion runs on the dataset, and a second run with no changes does nothing.
2. A query returns up to 5 results, one per document, with the card fields above.
3. Off-topic queries show the "no good matches" state.
4. The eval runs with one command and prints a hit rate; the fixture integration tests and the Playwright tests pass locally, including the filter invariant.
5. A fresh clone works with `docker compose up` plus the documented data steps.

Deliberately left out: chat and streaming (a separate practice project).
