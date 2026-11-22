#!/usr/bin/env bash
set -euo pipefail

SNAPSHOT="service-public-20261030"
BASE="https://huggingface.co/datasets/AgentPublic/service-public/resolve/main/data/$SNAPSHOT"
DEST="$(cd "$(dirname "$0")/.." && pwd)/data/$SNAPSHOT"
FILE="service_public_part_0.parquet"

mkdir -p "$DEST"
if [ -f "$DEST/$FILE" ]; then
  echo "$DEST/$FILE already downloaded"
  exit 0
fi

# download to .part so an interrupted run never leaves a truncated file under the final name; -C - resumes it
curl -fL -C - --progress-bar -o "$DEST/$FILE.part" "$BASE/$FILE"
mv "$DEST/$FILE.part" "$DEST/$FILE"
echo "saved $DEST/$FILE"
