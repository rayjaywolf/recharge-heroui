#!/usr/bin/env bash
set -euo pipefail
target="${1:?usage: db-backup.sh neon|r2}"
LOG=/var/log/neocharge/backups.log
mkdir -p "$(dirname "$LOG")"
log() { echo "$(date '+%Y-%m-%d %H:%M:%S') $*" >> "$LOG"; }
env_value() { grep -E "^$1=" "$2" | head -1 | cut -d= -f2-; }
dump="$(mktemp /var/tmp/neocharge-db-XXXXXX.dump)"
trap 'rm -f "$dump"' EXIT
started=$(date +%s)
fail() { log "$1 FAILED after $(( $(date +%s) - started ))s"; exit 1; }
docker exec vps-postgres-1 sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$dump" 2>> "$LOG" || fail "DUMP for $target"
size="$(du -h "$dump" | cut -f1)"
case "$target" in
  neon)
    url="$(env_value NEON_DIRECT_URL /etc/neocharge/backup.env)"
    docker exec -i vps-postgres-1 pg_restore --clean --if-exists --no-owner --no-privileges --single-transaction -d "$url" < "$dump" >> "$LOG" 2>&1 || fail "NEON COPY"
    log "NEON COPY SUCCEEDED $size in $(( $(date +%s) - started ))s"
    ;;
  r2)
    endpoint="$(env_value S3_ENDPOINT /etc/neocharge/api.env)"
    bucket="$(env_value S3_BUCKET /etc/neocharge/api.env)"
    key="backups/postgres/$(date -u +%Y-%m-%dT%H-%M-%SZ).dump"
    curl -sSf --aws-sigv4 "aws:amz:auto:s3" \
      --user "$(env_value S3_ACCESS_KEY_ID /etc/neocharge/api.env):$(env_value S3_SECRET_ACCESS_KEY /etc/neocharge/api.env)" \
      -T "$dump" "${endpoint%/}/$bucket/$key" >> "$LOG" 2>&1 || fail "R2 BACKUP"
    log "R2 BACKUP SUCCEEDED $size to $key in $(( $(date +%s) - started ))s"
    ;;
  *)
    echo "unknown target $target" >&2
    exit 2
    ;;
esac
