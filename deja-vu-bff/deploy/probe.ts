// A healthy private listener refuses an unpaired device. Never call a paid route.
const cert = process.env.TLS_CERT_FILE;
if (!cert) throw Error("Missing probe certificate");
const response = await fetch(
  "https://127.0.0.1:" + (process.env.PRIVATE_PORT ?? "3443") + "/v1/device",
  {
    tls: { ca: await Bun.file(cert).text() },
    redirect: "error",
    signal: AbortSignal.timeout(3000),
  },
);
if (response.status !== 401) throw Error("Unexpected device response");
export {};
