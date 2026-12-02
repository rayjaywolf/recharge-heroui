#!/usr/bin/env bash
set -euo pipefail
VPS="${VPS:-root@189.72.189.183}"
if [ $# -ne 1 ] || [ ! -f "$1" ]; then
  echo "Usage: infra/vps/run-sql.sh path/to/change.sql" >&2
  exit 1
fi
echo "Running $1 on the production database at $VPS"
ssh -o BatchMode=yes "$VPS" 'docker exec -i vps-postgres-1 sh -c "psql -v ON_ERROR_STOP=1 --single-transaction -U \"\$POSTGRES_USER\" -d \"\$POSTGRES_DB\""' < "$1"
