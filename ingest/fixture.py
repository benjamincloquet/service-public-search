"""Build the committed test fixture from the full dataset.

Keeps, for every eval question, the best chunks of its expected documents plus the
nearest chunks of other documents (look-alike distractors), then writes them with
their vectors to fixtures/chunks.jsonl.gz.
"""

import argparse
import gzip
import json
import urllib.request
from pathlib import Path

import numpy as np
import pyarrow.parquet as pq

from ingest import COLUMNS, DEFAULT_PARQUET, to_row

ROOT = Path(__file__).resolve().parent.parent
QUESTIONS = ROOT / "eval/questions.json"
OUT = ROOT / "fixtures/chunks.jsonl.gz"

CHUNKS_PER_EXPECTED_DOCUMENT = 6
DISTRACTORS_PER_QUESTION = 8
CHUNKS_PER_DISTRACTOR_DOCUMENT = 2
MIN_CHUNKS, MAX_CHUNKS = 200, 500


BATCH = 32  # TEI max_client_batch_size


def embed(texts, tei_url):
    out = []
    for i in range(0, len(texts), BATCH):
        req = urllib.request.Request(
            f"{tei_url}/embed",
            data=json.dumps({"inputs": texts[i : i + BATCH]}).encode(),
            headers={"Content-Type": "application/json"},
        )
        with urllib.request.urlopen(req) as res:
            out.extend(json.load(res))
    return np.array(out)


def unit(m):
    return m / np.linalg.norm(m, axis=-1, keepdims=True)


def select(rows, vectors, questions, qvecs):
    """Return the set of row indexes to keep."""
    doc_ids = np.array([r["doc_id"] for r in rows])
    sims = qvecs @ vectors.T  # cosine: both sides are unit length
    keep = set()
    for q, sim in zip(questions, sims):
        expected = np.isin(doc_ids, q["expected"])
        order = np.argsort(-sim, kind="stable")

        per_document = {}
        for i in order[expected[order]]:
            if per_document.get(doc_ids[i], 0) < CHUNKS_PER_EXPECTED_DOCUMENT:
                per_document[doc_ids[i]] = per_document.get(doc_ids[i], 0) + 1
                keep.add(int(i))

        per_document, taken = {}, 0
        for i in order[~expected[order]]:
            if taken == DISTRACTORS_PER_QUESTION:
                break
            if per_document.get(doc_ids[i], 0) < CHUNKS_PER_DISTRACTOR_DOCUMENT:
                per_document[doc_ids[i]] = per_document.get(doc_ids[i], 0) + 1
                keep.add(int(i))
                taken += 1
    return keep


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--parquet", type=Path, default=DEFAULT_PARQUET)
    ap.add_argument("--tei-url", default="http://localhost:8080")
    args = ap.parse_args()

    questions = json.loads(QUESTIONS.read_text())
    qvecs = unit(embed([q["question"] for q in questions], args.tei_url))

    raw = pq.ParquetFile(args.parquet).read(columns=COLUMNS)
    rows = [to_row(r) for r in raw.to_pylist()]
    vectors = unit(np.array([r["embedding"] for r in rows]))

    keep = sorted(select(rows, vectors, questions, qvecs))
    if not MIN_CHUNKS <= len(keep) <= MAX_CHUNKS:
        raise SystemExit(
            f"{len(keep)} chunks selected, expected {MIN_CHUNKS}-{MAX_CHUNKS}"
        )

    expected = {d for q in questions for d in q["expected"]}
    kept_docs = {rows[i]["doc_id"] for i in keep}
    if expected - kept_docs:
        raise SystemExit(
            f"expected documents missing from the sample: {sorted(expected - kept_docs)}"
        )

    OUT.parent.mkdir(exist_ok=True)
    # mtime=0 keeps the bytes identical across runs
    with gzip.GzipFile(OUT, "wb", mtime=0) as f:
        for i in keep:
            f.write((json.dumps(rows[i], ensure_ascii=False) + "\n").encode())
    print(
        f"{len(keep)} chunks, {len(kept_docs)} documents ({len(expected)} expected) -> {OUT}"
    )


if __name__ == "__main__":
    main()
