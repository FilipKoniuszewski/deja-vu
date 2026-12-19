#!/bin/sh
# Exercise the release entry point using only a temporary database and test TLS.
set -eu
cd "$(dirname "$0")/.."
work=$(mktemp -d)
pid=
cleanup() {
  if [ -n "$pid" ]; then kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true; fi
  rm -rf "$work"
}
trap cleanup EXIT
mkdir -p "$work/src/private" "$work/src/qdrant"
cp package.json bun.lock deploy/probe.ts "$work/"
cp src/openai.ts "$work/src/"
cp src/private/*.ts "$work/src/private/"
cp src/qdrant/cloud.ts src/qdrant/morningIndex.ts "$work/src/qdrant/"
cd "$work"
bun install --production --frozen-lockfile --ignore-scripts
bun build src/private/index.ts --target=bun --outfile=server.js
rm -rf node_modules src
cat > test.cnf <<'CONF'
[req]
distinguished_name=dn
x509_extensions=ext
prompt=no
[dn]
CN=localhost
[ext]
subjectAltName=IP:127.0.0.1
CONF
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -config test.cnf \
  -keyout localhost.key -out localhost.crt 2>/dev/null
export PRIVATE_DATA_DIR="$work/state" TLS_KEY_FILE="$work/localhost.key" TLS_CERT_FILE="$work/localhost.crt"
export PRIVATE_HOST=127.0.0.1 PRIVATE_PORT=0 PRIVATE_MEMORY_ENABLED=false PRIVATE_REPORTS_ENABLED=false TZ=Europe/Warsaw
if PRIVATE_DATA_DIR=relative bun server.js stats >/dev/null 2>&1; then exit 1; fi
bun server.js serve > listener.log &
pid=$!
for i in 1 2 3 4 5; do
  if grep -q '^https://127.0.0.1:' listener.log; then break; fi
  sleep 1
done
PRIVATE_PORT=$(sed -n 's|^https://127.0.0.1:\([0-9]*\)/$|\1|p' listener.log)
test -n "$PRIVATE_PORT"
bun probe.ts
test -s "$PRIVATE_DATA_DIR/private.sqlite"
kill "$pid"
wait "$pid" 2>/dev/null || true
pid=
bun server.js stats >/dev/null
echo "Private release bundle, TLS, authentication and SQLite reopen passed"
