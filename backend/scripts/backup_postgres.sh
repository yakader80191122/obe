#!/usr/bin/env bash
# Nightly PostgreSQL backup & 14-day retention script for CampusPulse production VPS
# Example cron (02:15 AM daily):
#   15 2 * * * /opt/campuspulse/backend/scripts/backup_postgres.sh >> /var/log/campuspulse_backup.log 2>&1

set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/var/backups/campuspulse}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
ENV_FILE="${ENV_FILE:-/opt/campuspulse/backend/.env}"

if [[ -f "$ENV_FILE" ]]; then
  set -a
  # shellcheck disable=SC1090
  source "$ENV_FILE"
  set +a
fi

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "ERROR: DATABASE_URL is not set." >&2
  exit 1
fi

PG_URI="${DATABASE_URL/postgresql+asyncpg:\/\//postgresql://}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT_FILE="${BACKUP_DIR}/campuspulse_${STAMP}.sql.gz"

mkdir -p "$BACKUP_DIR"
pg_dump --no-owner --no-privileges "$PG_URI" | gzip > "$OUT_FILE"
find "$BACKUP_DIR" -name "campuspulse_*.sql.gz" -type f -mtime +"$RETENTION_DAYS" -delete

echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] Backup written to $OUT_FILE ($(du -h "$OUT_FILE" | cut -f1))"
