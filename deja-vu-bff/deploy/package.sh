#!/bin/sh
# Prepare a minimal archive from the committed BFF tree for a fresh staging VM.
set -eu
cd "$(dirname "$0")/.."
if ! git diff --quiet HEAD -- .; then
  echo "Commit or restore pending backend changes before packaging." >&2
  exit 1
fi
umask 077
out=$(mktemp -d)/deja-vu-$(git rev-parse --short HEAD).tar.gz
git archive --format=tar.gz --output="$out" HEAD \
  .dockerignore Dockerfile compose.yaml bun.lock package.json \
  deploy/probe.ts deploy/check.sh deploy/rollout.sh src/openai.ts src/qdrant/cloud.ts \
  src/qdrant/morningIndex.ts ':(glob)src/private/*.ts'
printf '%s\n' "$out"
