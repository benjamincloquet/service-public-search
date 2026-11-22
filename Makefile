.PHONY: up down download-data ingest-sample fixture search eval

up:
	docker compose up -d --wait

down:
	docker compose down

download-data:
	./ingest/download.sh

ingest-sample: download-data
	cd ingest && uv run python ingest.py --sample

# needs TEI running (make up)
fixture: download-data
	cd ingest && uv run python fixture.py

search:
	@test -n "$(Q)" || { echo 'Usage: make search Q="Comment renouveler mon passeport ?"'; exit 1; }
	@cd app && { test -d node_modules || npm ci --silent; } && npm run -s search -- "$(Q)"

eval:
	@cd app && { test -d node_modules || npm ci --silent; } && npm run -s eval
