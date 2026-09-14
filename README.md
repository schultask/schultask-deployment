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

## License

MIT
