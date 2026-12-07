#!/usr/bin/env bash
set -Eeuo pipefail

if [ ! -e /opt/apps/sistem-safar-gold ]; then
  git clone --no-checkout https://github.com/kotagedejewellery/safar-gold.git /opt/apps/sistem-safar-gold
fi
cd /opt/apps/sistem-safar-gold
test -d .git || { echo 'Safar checkout is not a Git repository' >&2; exit 1; }
origin=$(git remote get-url origin)
case "$origin" in
  https://github.com/kotagedejewellery/safar-gold.git|git@github.com:kotagedejewellery/safar-gold.git) ;;
  *) echo 'Unexpected Safar repository origin' >&2; exit 1 ;;
esac
git fetch --depth=1 origin "$DEPLOY_SHA"
git checkout --detach "$DEPLOY_SHA"
if [ ! -e .env.production ]; then
  command -v openssl >/dev/null || { echo 'OpenSSL is required to initialize Safar secrets' >&2; exit 1; }
  auth_secret=$(openssl rand -hex 32)
  database_password=$(openssl rand -hex 32)
  app_password=$(openssl rand -hex 32)
  umask 077
  ( set -o noclobber; printf 'SAFAR_HOST=safargold.com\nORIGIN=https://safargold.com\nBETTER_AUTH_URL=https://safargold.com\nBETTER_AUTH_SECRET=%s\nSAFAR_POSTGRES_PASSWORD=%s\nSAFAR_APP_PASSWORD=%s\n' "$auth_secret" "$database_password" "$app_password" > .env.production )
  unset auth_secret database_password app_password
fi
grep -qx 'SAFAR_HOST=safargold.com' .env.production || { echo 'Expected SAFAR_HOST=safargold.com' >&2; exit 1; }
compose=(docker compose --env-file .env.production -f compose.production.yml)
preflight=(docker compose --env-file .env.production -f compose.production.yml -f compose.preflight.yml)
"${compose[@]}" config -q

old_stopped=0
rollback() {
  if [ "$old_stopped" = 1 ]; then
    "${compose[@]}" stop app || true
    if docker start safar-gold-app-1 >/dev/null; then
      echo 'Restarted the previous Safar container after failed cutover; verify its availability.' >&2
    else
      echo 'Could not restart the previous Safar container; manual recovery required.' >&2
    fi
  fi
}
trap rollback ERR

wait_health() {
  local container health
  for attempt in {1..24}; do
    container=$("${compose[@]}" ps -q app)
    health=$(docker inspect --format '{{.State.Health.Status}}' "$container" 2>/dev/null || true)
    [ "$health" = healthy ] && return 0
    sleep 5
  done
  echo 'Safar health check failed' >&2
  return 1
}

if docker inspect safar-gold-app-1 >/dev/null 2>&1; then
  project=$(docker inspect --format '{{index .Config.Labels "com.docker.compose.project"}}' safar-gold-app-1)
  service=$(docker inspect --format '{{index .Config.Labels "com.docker.compose.service"}}' safar-gold-app-1)
  [ "$project" = safar-gold ] && [ "$service" = app ] || { echo 'Unexpected old Safar container identity' >&2; exit 1; }
  if [ "$(docker inspect --format '{{.State.Running}}' safar-gold-app-1)" = true ]; then
    "${preflight[@]}" up -d --build
    wait_health
    docker stop safar-gold-app-1 >/dev/null
    old_stopped=1
  fi
fi

"${compose[@]}" up -d --build
wait_health
# Traefik only routes to the new container after it sees the healthy status, which can lag
# Docker's health check by a few seconds, so the public checks are retried before failing.
verify_public() {
  local redirect
  curl --fail --silent --show-error --max-time 20 https://safargold.com/api/health >/dev/null || return 1
  redirect=$(curl --silent --show-error --max-time 20 --output /dev/null --write-out '%{redirect_url}' https://www.safargold.com/api/health) || return 1
  [ "$redirect" = 'https://safargold.com/api/health' ] || { echo 'Unexpected www redirect' >&2; return 1; }
}
for attempt in {1..20}; do
  verify_public && break
  [ "$attempt" -lt 20 ] || { echo 'Safar public verification failed' >&2; false; }
  sleep 3
done
old_stopped=0
echo 'Safar deployment passed health verification.'
