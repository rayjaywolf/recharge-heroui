#!/usr/bin/env bash
set -euo pipefail
cd /opt/neocharge
LOG=/var/log/neocharge/deploys.log
COMPOSE=(docker compose -f infra/vps/docker-compose.yaml --progress plain)
mkdir -p "$(dirname "$LOG")"
log() { echo "$(date '+%Y-%m-%d %H:%M:%S') $*" >> "$LOG"; }

is_running() { [ "$(docker inspect -f '{{.State.Running}}' "$1" 2>/dev/null)" = "true" ]; }
is_live() { is_running "$1" && [ "$(docker inspect -f '{{.HostConfig.RestartPolicy.Name}}' "$1")" != "no" ]; }
exists() { docker inspect "$1" > /dev/null 2>&1; }
port_of() {
  case "$1" in
    api-blue) echo 8080 ;;
    api-green) echo 8081 ;;
    web-blue) echo 3000 ;;
    web-green) echo 3001 ;;
  esac
}

retire() {
  exists "$1" || return 0
  if is_running "$1"; then
    docker update --restart=no "$1" > /dev/null
    docker kill --signal TERM "$1" > /dev/null
    log "Old $1 is finishing its open requests and will stop by itself"
  else
    docker rm "$1" > /dev/null
  fi
}

# Provenance adds a timestamp, which would make unchanged images look new.
build() {
  docker build --provenance=false --progress plain -t neocharge-api:live -f Dockerfile . >> "$LOG" 2>&1 &&
    docker build --provenance=false --progress plain -t neocharge-web:live -f infra/vps/web.Dockerfile . >> "$LOG" 2>&1
}

# swap <api|web> <health path>: start the idle colour, then retire the live one.
swap() {
  local app=$1 health=$2 live next
  if is_live "vps-$app-blue-1"; then live=blue next=green; else live=green next=blue; fi
  if ! $restart_all && is_live "vps-$app-$live-1" &&
    [ "$(docker inspect -f '{{.Image}}' "vps-$app-$live-1")" = "$(docker image inspect -f '{{.Id}}' "neocharge-$app:live")" ]; then
    log "Nothing changed in $app, leaving it running"
    return 0
  fi
  if exists "vps-$app-$next-1"; then
    docker stop -t 900 "vps-$app-$next-1" > /dev/null
  fi
  "${COMPOSE[@]}" --profile "$app" up -d --no-deps --force-recreate "$app-$next" >> "$LOG" 2>&1
  local port; port=$(port_of "$app-$next")
  for _ in $(seq 1 90); do
    if curl -fsS -o /dev/null "http://127.0.0.1:$port$health"; then
      log "New $app is healthy on port $port, moving traffic to it"
      retire "vps-$app-$live-1"
      return 0
    fi
    if ! is_running "vps-$app-$next-1"; then break; fi
    sleep 1
  done
  log "New $app never became healthy, keeping the old one"
  docker logs --tail 50 "vps-$app-$next-1" >> "$LOG" 2>&1 || true
  docker rm -f "vps-$app-$next-1" > /dev/null 2>&1 || true
  return 1
}

git fetch --quiet origin main
if [ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ] && [ "${1:-}" != "--force" ]; then
  exit 0
fi
previous="$(git rev-parse HEAD)"
git reset --quiet --hard origin/main
changed="$(git diff --name-only "$previous" HEAD)"
# Settings outside the images changed, or someone asked for it.
restart_all=false
if [ "${1:-}" = "--force" ] || grep -q "^infra/vps/docker-compose.yaml$" <<< "$changed"; then restart_all=true; fi
commit="$(git log -1 --format='%h "%s" by %an')"
started=$(date +%s)
log "DEPLOY STARTED $commit"
if build && "${COMPOSE[@]}" up -d >> "$LOG" 2>&1 && swap api /health && swap web /healthz; then
  docker image prune -f > /dev/null
  if [ "${1:-}" = "--force" ] || grep -q "^infra/vps/Caddyfile$" <<< "$changed"; then
    "${COMPOSE[@]}" exec -T caddy caddy reload --config /etc/caddy/site/Caddyfile --adapter caddyfile >> "$LOG" 2>&1
  fi
  if grep -qE "^infra/vps/[^/]+\.(service|timer)$" <<< "$changed"; then
    cp infra/vps/*.service infra/vps/*.timer /etc/systemd/system/
    systemctl daemon-reload
  fi
  if grep -qE "^infra/vps/(webhook\.py|neocharge-webhook\.service)$" <<< "$changed"; then
    systemctl restart --no-block neocharge-webhook.service
  fi
  log "DEPLOY SUCCEEDED $commit in $(( $(date +%s) - started ))s"
else
  log "DEPLOY FAILED $commit after $(( $(date +%s) - started ))s, the previous version is still running"
  exit 1
fi
