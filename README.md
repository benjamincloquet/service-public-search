# service-public-search

Semantic search over Service-Public.fr documents. See `SPEC.md` for what is built and why.

## Requirements
Docker (with Compose), Node 22, [uv](https://docs.astral.sh/uv/), curl.

## Setup
```sh
make up              # Postgres + pgvector and the TEI embedding server; waits until both are healthy
make ingest          # downloads the dataset if missing, loads all 35,942 chunks (a few minutes)
```

`make ingest-sample` loads only the first 5,000 chunks, for a quick start.

The first `make up` pulls the images and downloads the bge-m3 weights (a few minutes). The database schema in `db/migrations/` is applied only when the Postgres volume is first created; `make down` keeps the volumes. Re-running `make ingest` or `make ingest-sample` skips unchanged chunks (compared by `chunk_xxh64`), so a second run writes nothing.

## Commands
| Command | What it does |
| --- | --- |
| `make up` | Start the services and wait until healthy |
| `make down` | Stop the services (data volumes are kept) |
| `make download-data` | Download the pinned dataset snapshot into `data/` |
| `make ingest` | Load every chunk of the dataset into Postgres |
| `make ingest-sample` | Load the first 5,000 chunks into Postgres |
| `make search Q="..."` | Embed a question via TEI and print the 20 closest chunks with cosine scores |
| `make doc ID=F1040` | Print the service-public.fr URL of a document (needs `make up`) |
| `make eval` | Run the eval questions through the same search as the app and print hit rate@5 |
| `make e2e` | Playwright browser tests: starts the app on a throwaway fixture database with cached query vectors (needs Docker and Google Chrome, not `make up`) |
| `make lint` | Check TypeScript (ESLint, Prettier) and Python (Ruff); writes nothing |
| `make format` | Apply the formatters and autofixes |
| `make test` | Lint, typecheck, then run the tests; the search tests start a throwaway Postgres container (needs Docker, not `make up`) and load `fixtures/` |

## Results and what it taught
- **Eval**: 24 French questions (direct, vague, tricky) hit at rank 5 or better, 24/24, on the full dataset; the 5 off-topic questions return nothing. Run `make eval`.
- **Filters belong in the SQL.** Filtering after the vector search can leave fewer than 5 results or hide good ones; the `WHERE` clause runs inside the query, and a test checks that every result satisfies the active filters.
- **One result per document.** A document is split into many chunks, so the search over-fetches 20 chunks and keeps the best per document. A long document can therefore crowd out others and a query may return fewer than 5 results; this is an accepted trade-off.
- **A threshold needs data.** The no-match cutoff of 0.5 cosine similarity comes from measured scores: plain off-topic questions top out at 0.48 and on-topic ones start at 0.58. Off-topic questions that sound administrative (another country's VAT) still score 0.55 to 0.65 and get through.
- **Queries must use the same embedding model as the dataset** (bge-m3, 1024 dimensions), so the vectors are comparable.

## Licence
Code: MIT, see `LICENSE`. Data: [AgentPublic/service-public](https://huggingface.co/datasets/AgentPublic/service-public) (Etalab 2.0), credit Service-Public.fr / DILA.
