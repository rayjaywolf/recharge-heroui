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
port_of() { [ "$1" = blue ] && echo 8080 || echo 8081; }

retire() {
  exists "$1" || return 0
  if is_running "$1"; then
    docker update --restart=no "$1" > /dev/null
    docker kill --signal TERM "$1" > /dev/null
    log "Old api $1 is finishing its open requests and will stop by itself"
  else
    docker rm "$1" > /dev/null
  fi
}

swap_api() {
  docker build --progress plain -t neocharge-api:live -f Dockerfile . >> "$LOG" 2>&1
  local live next
  if is_live vps-api-1 || is_live vps-api-blue-1; then live=blue next=green; else live=green next=blue; fi
  if exists "vps-api-$next-1"; then
    docker stop -t 900 "vps-api-$next-1" > /dev/null
  fi
  "${COMPOSE[@]}" --profile api up -d --no-deps --force-recreate "api-$next" >> "$LOG" 2>&1
  local port; port=$(port_of "$next")
  for _ in $(seq 1 90); do
    if curl -fsS -o /dev/null "http://127.0.0.1:$port/health"; then
      log "New api is healthy on port $port, moving traffic to it"
      retire "vps-api-$live-1"
      retire vps-api-1
      return 0
    fi
    if ! is_running "vps-api-$next-1"; then break; fi
    sleep 1
  done
  log "New api never became healthy, keeping the old one"
  docker logs --tail 50 "vps-api-$next-1" >> "$LOG" 2>&1 || true
  docker rm -f "vps-api-$next-1" > /dev/null 2>&1 || true
  return 1
}

git fetch --quiet origin main
if [ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ] && [ "${1:-}" != "--force" ]; then
  exit 0
fi
previous="$(git rev-parse HEAD)"
git reset --quiet --hard origin/main
changed="$(git diff --name-only "$previous" HEAD)"
commit="$(git log -1 --format='%h "%s" by %an')"
started=$(date +%s)
log "DEPLOY STARTED $commit"
if "${COMPOSE[@]}" up -d >> "$LOG" 2>&1 && swap_api; then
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
