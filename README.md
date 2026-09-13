# schultask-deployment

Data layer + reverse proxy + tunnel for Schultask, plus the frontend and backend as prebuilt containers pulled from GHCR:

- [schultask-backend](https://github.com/abdulaziz-bd/schultask-backend) → `ghcr.io/abdulaziz-bd/schultask-backend`
- [schultask-frontend](https://github.com/abdulaziz-bd/schultask-frontend) → `ghcr.io/abdulaziz-bd/schultask-frontend`

```
docker-compose.yml       # production-shaped: data layer has no published ports
docker-compose.dev.yml   # local-dev override: publishes every service's port to localhost
.env.example
```

## Prerequisites

- Docker + Docker Compose

## Local development (full stack in Docker)

1. Copy the env file and fill in real values:
   ```bash
   cp .env.example .env
   ```
2. Bring everything up:
   ```bash
   docker compose -f docker-compose.yml -f docker-compose.dev.yml --env-file .env up -d
   ```
   This pulls `ghcr.io/abdulaziz-bd/schultask-backend:latest` and `ghcr.io/abdulaziz-bd/schultask-frontend:latest` — build and push those first from their own repos (or `docker build -t ghcr.io/abdulaziz-bd/schultask-backend:latest ../schultask-backend` etc. locally, if you have both repos checked out as siblings and don't want to wait on CI).
3. Backend health check: `curl http://localhost:3001/health`. Frontend: http://localhost:3000.

Data layer alone (backend/frontend run on the host instead, for fast reload during active development):
```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml --env-file .env up -d postgres redis minio
```

## Proxmox deployment (nginx-proxy + Let's Encrypt + Cloudflare Tunnel)

Nothing in `docker-compose.yml`'s ingress services (`nginx-proxy`, `acme-companion`, `cloudflared`) publishes a port to the host — the tunnel is outbound-only from `cloudflared`, so the box needs no port forwarding and works behind CGNAT. Traffic path: `internet → Cloudflare edge → cloudflared (outbound tunnel) → nginx-proxy:80 (proxy network) → backend:3001 / frontend:3000 (proxy network)`.

One-time setup, on the domain you'll use (this project doesn't run any of these steps for you — they're one-time account/dashboard actions):

1. Add your domain to Cloudflare (if not already) and make sure its nameservers point there.
2. In the Cloudflare dashboard: **Zero Trust → Networks → Tunnels → Create a tunnel** → choose **Docker** as the connector. Cloudflare shows a `cloudflared tunnel run --token <TOKEN>` command — copy just the token into `.env` as `CLOUDFLARE_TUNNEL_TOKEN`.
3. Still in the tunnel's config, add **two** Public Hostnames:
   - hostname = `API_HOSTNAME` (e.g. `api.yourdomain.com`), service = `http://nginx-proxy:80`
   - hostname = `APP_HOSTNAME` (e.g. `app.yourdomain.com`), service = `http://nginx-proxy:80`

   Cloudflare creates both DNS records for you.
4. On the Proxmox host, set in `.env`: `API_HOSTNAME`, `APP_HOSTNAME`, `ACME_EMAIL` (a real address — Let's Encrypt sends expiry notices there), `FRONTEND_ORIGIN` (= `https://` + `APP_HOSTNAME`), and `CLOUDFLARE_TUNNEL_TOKEN`.
5. Bring the stack up with the production compose file only — **no dev override**:
   ```bash
   docker compose -f docker-compose.yml --env-file .env up -d
   ```
6. Verify: `curl https://api.yourdomain.com/health` and open `https://app.yourdomain.com` from any machine (not just the Proxmox host).

This has not been run against a real Proxmox host, domain, or Cloudflare account — the config above is written to the pattern documented by nginx-proxy/acme-companion/cloudflared, but step 6 is the actual proof and hasn't happened yet.
