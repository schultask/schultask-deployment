# schultask-deployment

Docker Compose stack for Schultask: Postgres, Redis, MinIO, and a reverse proxy, alongside the [backend](https://github.com/schultask/schultask-backend) and [frontend](https://github.com/schultask/schultask-frontend) containers.

## Prerequisites

- Docker + Docker Compose

## Getting started

```bash
cp .env.example .env
docker compose -f docker-compose.yml -f docker-compose.dev.yml --env-file .env up -d
```

Frontend: http://localhost:3000 · Backend health check: http://localhost:3001/health

## Production ingress

Traffic goes Cloudflare tunnel, then nginx-proxy on port 80, then the backend or frontend. In the Cloudflare dashboard, point both public hostnames at `http://nginx-proxy:80`. If a hostname points straight at `backend:3001`, set `TRUST_PROXY=1` in `.env`.

The deploy workflow only recreates the backend and frontend. After a change to nginx-proxy settings, run `docker compose up -d nginx-proxy` on the server.

To check the ingress on your machine without touching a running stack:

```bash
docker build -t schultask-ingress-backend ../schultask-backend
sh test/ingress.sh
```

## Web search for the AI chat (optional)

Off by default. To offer it, add these two lines to `.env` and restart:

```
COMPOSE_PROFILES=search
OPENSERP_URL=http://openserp:7070
```

This starts the self-hosted OpenSERP container on the internal network. It has no published port. Each company must still switch web search on in its Data & privacy settings. Only short search words leave the server, and they go to DuckDuckGo.

## License

MIT
