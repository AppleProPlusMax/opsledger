#!/usr/bin/env bash
# OpsLedger Safe SQLite Online Backup Script (14-day retention)
# Example crontab (daily at 02:30):
#   30 2 * * * /opt/opsledger/deploy/backup-db.sh >> /var/log/opsledger-backup.log 2>&1
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/opsledger}"
DB_FILE="${DB_FILE:-${APP_DIR}/data/opsledger.db}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/opsledger}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"

if [[ ! -f "$DB_FILE" ]]; then
  echo "[Backup] Database file not found: $DB_FILE" >&2
  exit 1
fi

mkdir -p "$BACKUP_DIR"
STAMP=$(date +%Y%m%d-%H%M%S)
RAW_BACKUP="${BACKUP_DIR}/opsledger-${STAMP}.db"

if command -v sqlite3 >/dev/null 2>&1; then
  sqlite3 "$DB_FILE" ".backup '${RAW_BACKUP}'"
else
  node -e "
    const { DatabaseSync } = require('node:sqlite');
    const db = new DatabaseSync(process.argv[1]);
    db.exec(\"VACUUM INTO '\" + process.argv[2].replace(/'/g, \"''\") + \"'\");
  " "$DB_FILE" "$RAW_BACKUP"
fi

gzip -f "$RAW_BACKUP"
find "$BACKUP_DIR" -type f -name "opsledger-*.db.gz" -mtime +"${RETENTION_DAYS}" -delete

echo "[Backup] Completed: ${RAW_BACKUP}.gz"
