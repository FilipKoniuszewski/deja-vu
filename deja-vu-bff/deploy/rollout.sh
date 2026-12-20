#!/bin/bash
# Receive one docker save archive on stdin. The host owns Compose and TLS.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${DEJAVU_TLS_DIR:?Missing staging TLS directory}"
tag=${1:-}
[[ $tag =~ ^[0-9a-f]{40}$ ]] || exit 2
exec 9>.rollout.lock
flock -n 9 || exit 1
compose() { docker compose --env-file /dev/null "$@"; }
previous=$(compose ps -q backend)
if [[ -n $previous ]]; then
  previous=$(docker inspect -f '{{.Config.Image}}' "$previous")
  [[ $previous =~ ^deja-vu-private:[a-f0-9]{40}$ ]] || exit 1
  previous=${previous#*:}
  if [[ $previous == "$tag" ]]; then
    cat >/dev/null
    compose exec -T backend bun probe.ts
    exit
  fi
fi
docker load
docker image inspect "deja-vu-private:$tag" >/dev/null
start() {
  export RELEASE_TAG="$1"
  compose up --no-build --pull never -d --wait --wait-timeout 75 backend &&
    compose exec -T backend bun probe.ts
}
if start "$tag"; then
  echo "Healthy release $tag"
  exit 0
fi
if [[ -n $previous ]]; then
  echo "Restoring $previous" >&2
  start "$previous" || { echo "Rollback failed" >&2; exit 1; }
  exit 3
fi
compose stop backend
exit 1
