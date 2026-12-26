# Production backend on Railway

[All decisions](README.md) · **ADR 0022**

| Status   | Date       | Author(s)          |
| -------- | ---------- | ------------------ |
| Accepted | 2026-12-22 | Filip Koniuszewski |

> **Decision** · Run the production private backend on Railway and the Dev backend on the Mac. Stop waiting for an Oracle Cloud Always Free instance.

## Context

The private backend from [ADR 0019](0019-private-ai-reports.md) and [ADR 0021](0021-morning-note-embeddings.md) ran on the Mac. Reports and note recall worked only while the Mac was awake on the home network.

The plan was an Oracle Cloud Always Free Ampere A1 instance in Frankfurt. On 20 December a retry script received `Out of host capacity` 33 times. The temporary CLI session then expired. No instance was created.

The backend needs a Bun container, SQLite on a persistent disk for pairing, limits and usage, and outbound calls to OpenAI and Qdrant Cloud. It serves one person with occasional requests. On 22 December we compared Railway, Oracle AMD micro, Google Cloud e2-micro, Cloudflare Workers with D1, Render and keeping the Mac reachable through Tailscale. Google Cloud offers free machines only in US regions and charges for public IPv4. Workers would require rewriting the backend. Render's free service has no persistent disk. Tailscale still needs the Mac running.

A trial service on Railway ran in Amsterdam. It answered in 100–200 ms while awake and used about 72 MB of memory. One cold start after sleep took 1.22 seconds.

## Decision

### Environments

|                   | Production                        | Dev                                           |
| ----------------- | --------------------------------- | --------------------------------------------- |
| iPhone app        | Déjà Vu                           | Déjà Vu Dev                                   |
| Backend           | Railway `production`, one service | Mac, port 3444, restarts on change            |
| SQLite            | Railway volume at `/data`         | `~/Library/Application Support/DejaVuBFF-Dev` |
| Keys              | Sealed Railway Variables          | Ignored `deja-vu-bff/.env`                    |
| Qdrant collection | `deja_vu_morning_notes_v1`        | `deja_vu_morning_notes_dev_v1`                |

- OpenAI and Qdrant use separate keys for each environment. Each Qdrant key reads and writes only its own collection in one cluster. [`morningIndex`](../../deja-vu-bff/src/qdrant/morningIndex.ts) selects the collection from `RAILWAY_ENVIRONMENT_NAME`.
- Railway terminates HTTPS on its `up.railway.app` domain and puts the service to sleep when idle. The first request wakes it.
- A Railway Dev environment existed briefly on 22 December. We removed it because each backend change would have needed a deployment.

### Deployment and pairing

- Pushes run CI only. **Backend Deploy** with target `railway-prod` deploys a `main` commit that passed Backend CI. The project token is `RAILWAY_TOKEN` in the GitHub environment `railway-prod`.
- The production app reads its address from `EXPO_PUBLIC_PRODUCTION_RAILWAY_URL` at build time. Dev derives port 3444 from the Mac address.
- A single-use pairing code comes from `server.js pair` over Railway SSH. `~/.local/share/dejavu-railway/pair.command` adds a temporary SSH key and removes it afterwards.
- After pairing, turning on **Share data with AI** moves the existing note index to Railway with the same scope and IDs. Notes are not imported again. Indexes created through any earlier Mac address move as well.

### Data and consent

Filip approved Railway processing report evidence and morning notes on 22 December. The consent controls and approved scope from ADR 0019 and ADR 0021 still apply. Original notes stay on the iPhone.

Out of scope: Oracle, a separate staging environment and automatic deployments.

## Consequences

### Easier

- Reports and recall work when the Mac is off or away from home.
- Backend changes can be tested in Dev without deploying.
- Dev notes cannot reach the production collection, and the Dev key cannot read it.

### Harder

- Railway is now a processor of report evidence and notes. The free plan does not offer a choice of region.
- The 30-day trial started on 22 December. When it ends, the account must be switched to the free plan and the backend redeployed. Confirm the plan limits then.
- The first request after idle waits for the service to wake. One measurement took 1.22 seconds.
- Pairing requires the Railway CLI on the Mac.
- `compose.yaml`, `deploy/rollout.sh` and the staging archive come from the Oracle plan. Backend CI still uses them to test the container image.
