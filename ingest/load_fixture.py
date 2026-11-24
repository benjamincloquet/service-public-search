"""Load fixtures/chunks.jsonl.gz into Postgres through the same upsert as ingestion."""

import argparse
import gzip
import json
from pathlib import Path

import psycopg
from pgvector.psycopg import register_vector

from ingest import upsert

FIXTURE = Path(__file__).resolve().parent.parent / "fixtures/chunks.jsonl.gz"


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--dsn", required=True)
    args = ap.parse_args()

    with gzip.open(FIXTURE, "rt", encoding="utf-8") as f:
        rows = [json.loads(line) for line in f if line.strip()]
    with psycopg.connect(args.dsn) as conn:
        register_vector(conn)
        with conn.cursor() as cur:
            upsert(cur, rows)
    print(f"loaded {len(rows)} chunks")


if __name__ == "__main__":
    main()
