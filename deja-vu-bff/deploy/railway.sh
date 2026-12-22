#!/bin/sh
# Use only the private bundle from the current commit. Never upload the checkout.
set -eu
cd "$(dirname "$0")/.."
: "${RAILWAY_PROJECT_ID:?}" "${RAILWAY_SERVICE_ID:?}" "${RAILWAY_ENVIRONMENT_ID:?}"
archive=$(./deploy/package.sh)
stage=$(dirname "$archive")
trap 'rm -rf "$stage"' EXIT
tar -xzf "$archive" -C "$stage"
cd "$stage"
rm "$(basename "$archive")" compose.yaml deploy/check.sh deploy/rollout.sh
# Railway mounts the volume as root. Drop privileges before opening SQLite.
cat >> Dockerfile <<'DOCKER'
USER root
RUN apt-get update && apt-get install -y --no-install-recommends gosu && rm -rf /var/lib/apt/lists/*
ENV PORT=8080
ENTRYPOINT ["sh","-ec","test \"$RAILWAY_VOLUME_MOUNT_PATH\" = /data && chown bun:bun /data && exec gosu bun bun server.js railway"]
CMD []
DOCKER
bunx @railway/cli@5.91.2 up --project "$RAILWAY_PROJECT_ID" --environment "$RAILWAY_ENVIRONMENT_ID" --service "$RAILWAY_SERVICE_ID" --detach
