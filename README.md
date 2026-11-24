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

Data: [AgentPublic/service-public](https://huggingface.co/datasets/AgentPublic/service-public) (Etalab 2.0), credit Service-Public.fr / DILA.
