.PHONY: dev up down download-data ingest ingest-sample fixture query-vectors search doc eval test e2e lint format

# serves POST /api/search on :3000; needs make up
dev:
	@cd app && { test -d node_modules || npm ci --silent; } && npm run -s dev

up:
	docker compose up -d --wait

down:
	docker compose down

download-data:
	./ingest/download.sh

ingest: download-data
	cd ingest && uv run python ingest.py

ingest-sample: download-data
	cd ingest && uv run python ingest.py --sample

# needs TEI running (make up)
fixture: download-data
	cd ingest && uv run python fixture.py

search:
	@test -n "$(Q)" || { echo 'Usage: make search Q="Comment renouveler mon passeport ?"'; exit 1; }
	@cd app && { test -d node_modules || npm ci --silent; } && npm run -s search -- "$(Q)"

# prints the url of a document; needs make up
doc:
	@test -n "$(ID)" || { echo 'Usage: make doc ID=F1040'; exit 1; }
	@cd app && { test -d node_modules || npm ci --silent; } && npm run -s doc -- "$(ID)"

eval:
	@cd app && { test -d node_modules || npm ci --silent; } && npm run -s eval

# needs TEI running (make up); embeds only questions missing from the cache
query-vectors:
	@cd app && { test -d node_modules || npm ci --silent; } && npm run -s query-vectors

test: lint
	@cd app && { test -d node_modules || npm ci --silent; } && npm run -s typecheck && npm run -s test

# browser tests: needs Docker and Google Chrome, not make up; starts the app on a throwaway fixture database
e2e:
	@cd app && { test -d node_modules || npm ci --silent; } && npm run -s e2e

# checks only, no writes
lint:
	@cd app && { test -d node_modules || npm ci --silent; } && npm run -s lint
	cd ingest && uv run ruff check . && uv run ruff format --check .

# applies fixes
format:
	@cd app && { test -d node_modules || npm ci --silent; } && npm run -s format
	cd ingest && uv run ruff check --fix . && uv run ruff format .
