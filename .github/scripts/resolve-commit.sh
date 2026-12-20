#!/bin/bash
set -euo pipefail
if [[ $GITHUB_REF != refs/heads/main || ! $1 =~ ^[0-9a-fA-F]{7,40}$ ]]; then
  echo "Use main and a 7–40 character hexadecimal SHA." >&2
  exit 1
fi
sha=$(git rev-parse --disambiguate="$(echo "$1" | tr A-F a-f)")
if [[ ! $sha =~ ^[0-9a-f]{40}$ ]] || [[ $(git cat-file -t "$sha") != commit ]] ||
   ! git merge-base --is-ancestor "$sha" "$GITHUB_SHA"; then
  echo "Unknown or ambiguous SHA, or commit outside main. Check the full SHA." >&2
  exit 1
fi
echo "$sha"
