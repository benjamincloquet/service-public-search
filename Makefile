.PHONY: download-data ingest-sample

download-data:
	./ingest/download.sh

ingest-sample:
	cd ingest && uv run python ingest.py --sample
