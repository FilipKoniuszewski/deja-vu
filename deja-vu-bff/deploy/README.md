# Private backend preflight

Run `./deploy/check.sh` from the BFF directory with Bun and OpenSSL. It builds only the private server, starts it on a temporary loopback port and checks TLS, token enforcement and reopening a disposable SQLite database.

Run `./deploy/package.sh` on the Mac to print the path to a staging archive. It contains only committed build inputs and the preflight scripts. Extract it into an empty directory on the VM. Set `RELEASE_TAG` to the short commit hash in the archive name.

For a **fresh Linux staging host** with Docker Compose, use a dedicated directory outside the checkout for the loopback certificate. Use a current Docker Engine (28 or later). Keep the firewall closed to public inbound connections on port 3443. These commands create test credentials only. Never copy the Mac environment files.

```sh
export DEJAVU_TLS_DIR=/opt/deja-vu/staging-tls
export RELEASE_TAG=${RELEASE_TAG:-$(git rev-parse --short HEAD)}
docker compose --env-file /dev/null build
uid=$(docker run --rm --entrypoint id "deja-vu-private:$RELEASE_TAG" -u)
sudo install -d -o "$uid" -m 700 "$DEJAVU_TLS_DIR"
sudo test ! -e "$DEJAVU_TLS_DIR/localhost.key" &&
  sudo openssl req -x509 -newkey rsa:2048 -nodes -days 30 \
    -subj /CN=localhost -addext subjectAltName=IP:127.0.0.1 \
    -keyout "$DEJAVU_TLS_DIR/localhost.key" -out "$DEJAVU_TLS_DIR/localhost.crt"
sudo chown "$uid" "$DEJAVU_TLS_DIR/localhost.crt" "$DEJAVU_TLS_DIR/localhost.key"
sudo chmod 600 "$DEJAVU_TLS_DIR/localhost.crt" "$DEJAVU_TLS_DIR/localhost.key"
docker compose --env-file /dev/null up -d --wait
docker compose --env-file /dev/null exec backend bun probe.ts
docker compose --env-file /dev/null exec backend bun server.js stats
docker compose --env-file /dev/null down
```

The check expects a trusted loopback TLS response and HTTP 401 on the device route. Compose keeps the named database volume across restarts. The Mac listener keeps its existing directory unless `PRIVATE_DATA_DIR` is set to an absolute path.

The staging configuration has no service keys. Reports and memory are disabled. Keep production pairing, the iPhone's consent and vector namespace unchanged until migration is ready. The loopback certificate is for this host alone. The iPhone must use a separate trusted HTTPS endpoint inside the private network.
