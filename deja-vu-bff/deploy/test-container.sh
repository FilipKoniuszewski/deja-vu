#!/bin/bash
# Exercise the exact delivery path on an isolated GitHub ARM64 runner.
set -euo pipefail
cd "$(dirname "$0")/.."
[[ ${GITHUB_ACTIONS:-} == true && $(uname -m) == aarch64 ]]
export COMPOSE_PROJECT_NAME="ci-${GITHUB_RUN_ID}-${GITHUB_RUN_ATTEMPT}"
export DEJAVU_TLS_DIR="$RUNNER_TEMP/tls"
mkdir -m 711 "$DEJAVU_TLS_DIR"
trap 'docker compose --env-file /dev/null down -v' EXIT
image="deja-vu-private:$GITHUB_SHA"
docker build --platform linux/arm64 --label "org.opencontainers.image.source=$GITHUB_SERVER_URL/$GITHUB_REPOSITORY" -t "$image" .
uid=$(docker run --rm --entrypoint id "$image" -u)
test "$uid" -gt 0
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=localhost \
  -addext subjectAltName=IP:127.0.0.1 -keyout "$DEJAVU_TLS_DIR/localhost.key" \
  -out "$DEJAVU_TLS_DIR/localhost.crt" 2>/dev/null
sudo chown "$uid" "$DEJAVU_TLS_DIR/localhost.key"
docker save "$image" | ./deploy/rollout.sh "$GITHUB_SHA"
# A broken candidate must fail and leave the previous version serving.
bad=0000000000000000000000000000000000000000
echo -e "FROM $image\nCMD [\"invalid\"]" | docker build -t "deja-vu-private:$bad" -
status=0
docker save "deja-vu-private:$bad" | ./deploy/rollout.sh "$bad" || status=$?
test "$status" = 3
id=$(docker compose --env-file /dev/null ps -q backend)
test "$(docker inspect -f '{{.Config.Image}}' "$id")" = "$image"
docker exec "$id" bun probe.ts
docker exec "$id" bun server.js stats >/dev/null
