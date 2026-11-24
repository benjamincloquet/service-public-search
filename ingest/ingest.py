import argparse
import json
import os
from pathlib import Path

import psycopg
import pyarrow.parquet as pq
from pgvector.psycopg import register_vector

MODEL = "BAAI/bge-m3"
SAMPLE_ROWS = 5000
BATCH_SIZE = 500
DEFAULT_PARQUET = (
    Path(__file__).resolve().parent.parent
    / "data/service-public-20261030/service_public_part_0.parquet"
)
DEFAULT_DSN = "postgresql://search:search@localhost:5432/search"

COLUMNS = [
    "chunk_id",
    "doc_id",
    "chunk_index",
    "chunk_xxh64",
    "title",
    "surtitle",
    "theme",
    "audience",
    "context",
    "url",
    "introduction",
    "text",
    "chunk_text",
    "embeddings_bge-m3",
]

INSERT = """
INSERT INTO chunks (chunk_id, doc_id, chunk_index, chunk_xxh64, title, surtitle,
    theme, audience, context, url, introduction, text, chunk_text,
    embedding, embedding_model)
VALUES (%(chunk_id)s, %(doc_id)s, %(chunk_index)s, %(chunk_xxh64)s, %(title)s,
    %(surtitle)s, %(theme)s, %(audience)s, %(context)s, %(url)s,
    %(introduction)s, %(text)s, %(chunk_text)s, %(embedding)s, %(embedding_model)s)
ON CONFLICT (chunk_id) DO UPDATE SET
    doc_id = EXCLUDED.doc_id, chunk_index = EXCLUDED.chunk_index,
    chunk_xxh64 = EXCLUDED.chunk_xxh64, title = EXCLUDED.title,
    surtitle = EXCLUDED.surtitle, theme = EXCLUDED.theme,
    audience = EXCLUDED.audience, context = EXCLUDED.context, url = EXCLUDED.url,
    introduction = EXCLUDED.introduction, text = EXCLUDED.text,
    chunk_text = EXCLUDED.chunk_text, embedding = EXCLUDED.embedding,
    embedding_model = EXCLUDED.embedding_model
"""


def existing_hashes(cur, chunk_ids):
    cur.execute(
        "SELECT chunk_id, chunk_xxh64 FROM chunks"
        " WHERE chunk_id = ANY(%s) AND embedding_model = %s",
        (chunk_ids, MODEL),
    )
    return dict(cur.fetchall())


def split_values(raw):
    """Split a comma-joined string into its distinct values, keeping first-seen order."""
    parts = (p.strip() for p in (raw or "").split(","))
    return list(dict.fromkeys(p for p in parts if p))


def to_row(r):
    return {
        "chunk_id": r["chunk_id"],
        "doc_id": r["doc_id"],
        "chunk_index": r["chunk_index"],
        "chunk_xxh64": r["chunk_xxh64"],
        "title": r["title"] or "",
        "surtitle": r["surtitle"] or "",
        "theme": split_values(r["theme"]),
        "audience": split_values(r["audience"]),
        "context": r["context"] or [],
        "url": r["url"],
        "introduction": r["introduction"] or "",
        "text": r["text"] or "",
        "chunk_text": r["chunk_text"] or "",
        # stored as a JSON array string, e.g. "[-0.019,-0.005,...]"; a few values are
        # integer literals, which psycopg refuses to mix with floats
        "embedding": [float(x) for x in json.loads(r["embeddings_bge-m3"])],
        "embedding_model": MODEL,
    }


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--parquet", type=Path, default=DEFAULT_PARQUET)
    ap.add_argument(
        "--sample", action="store_true", help=f"load only the first {SAMPLE_ROWS} rows"
    )
    ap.add_argument("--dsn", default=os.environ.get("DATABASE_URL", DEFAULT_DSN))
    args = ap.parse_args()

    limit = SAMPLE_ROWS if args.sample else None
    pf = pq.ParquetFile(args.parquet)
    total = limit or pf.metadata.num_rows

    loaded = 0
    written = 0
    with psycopg.connect(args.dsn) as conn:
        register_vector(conn)
        with conn.cursor() as cur:
            for batch in pf.iter_batches(batch_size=BATCH_SIZE, columns=COLUMNS):
                rows = batch.to_pylist()
                if limit is not None:
                    rows = rows[: limit - loaded]
                known = existing_hashes(cur, [r["chunk_id"] for r in rows])
                # skip before to_row: parsing the vector string is the costly part
                changed = [
                    r for r in rows if known.get(r["chunk_id"]) != r["chunk_xxh64"]
                ]
                cur.executemany(INSERT, [to_row(r) for r in changed])
                conn.commit()
                loaded += len(rows)
                written += len(changed)
                print(f"{loaded}/{total}", flush=True)
                if limit is not None and loaded >= limit:
                    break
    print(f"written {written}, unchanged {loaded - written}")


if __name__ == "__main__":
    main()
