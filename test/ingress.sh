#!/bin/sh
# Boots the production compose file in a throwaway project and drives it through nginx-proxy the way the
# Cloudflare tunnel does. cloudflared itself is not started: a container on the proxy network stands in for it.
# Needs a backend image: docker build -t schultask-ingress-backend ../schultask-backend
# Never reads .env. Removes its own containers and volumes when it ends.
set -eu
cd "$(dirname "$0")/.."
unset COMPOSE_FILE COMPOSE_PROFILES TRUST_PROXY API_PUBLIC_URL
export BACKEND_IMAGE="${BACKEND_IMAGE:-schultask-ingress-backend}"
export POSTGRES_PASSWORD=ingress MINIO_ROOT_USER=ingress MINIO_ROOT_PASSWORD=ingress-secret
export JWT_SECRET=ingress-secret-ingress-secret-ingress
export API_HOSTNAME=api.ingress.test APP_HOSTNAME=app.ingress.test CLOUDFLARE_TUNNEL_TOKEN=not-a-token ACME_EMAIL=ingress@example.test

compose() { docker compose -p ingress-test --env-file /dev/null --project-directory . "$@"; }
stack() { compose -f docker-compose.yml -f test/ingress.override.yml "$@"; }
trap 'stack down -v --remove-orphans >/dev/null 2>&1' EXIT

setting() { # setting <name> <compose file>...
  name=$1; shift
  args=""; for f in "$@"; do args="$args -f $f"; done
  # shellcheck disable=SC2086
  compose $args config --format json | docker run --rm -i node:22-alpine node -e \
    "process.stdin.setEncoding('utf8');let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log(JSON.parse(s).services.backend.environment['$name']??'unset'))"
}
for files in "docker-compose.yml" "docker-compose.yml docker-compose.lan.yml" "docker-compose.yml docker-compose.dev.yml"; do
  # shellcheck disable=SC2086
  echo "$files: TRUST_PROXY=$(setting TRUST_PROXY $files) API_PUBLIC_URL=$(setting API_PUBLIC_URL $files)"
done

stack up -d postgres redis minio backend frontend nginx-proxy >/dev/null 2>&1
docker run --rm -i --network ingress-test_proxy node:22-alpine node - < test/ingress.client.js
