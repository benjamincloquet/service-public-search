.PHONY: up down download-data ingest-sample

up:
	docker compose up -d --wait

down:
	docker compose down

download-data:
	./ingest/download.sh

ingest-sample: download-data
	cd ingest && uv run python ingest.py --sample
