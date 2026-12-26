#!/usr/bin/env bash
set -euo pipefail
umask 077

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
BACKUP_DIR="${BACKUP_DIR:-$ROOT/backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
UPLOAD_DIR="${UPLOAD_DIR:-$ROOT/backend/uploads}"
MYSQL_CONTAINER="${MYSQL_CONTAINER:-blog_mvp_mysql}"
MYSQL_USER="${MYSQL_USER:-blog_user}"
MYSQL_PASSWORD="${MYSQL_PASSWORD:-blog_pass_change_me}"
MYSQL_DATABASE="${MYSQL_DATABASE:-blog_mvp}"
LOG_FILE="$BACKUP_DIR/backup.log"
BATCH="$(date +%Y%m%d-%H%M%S)"

mkdir -p "$BACKUP_DIR"
touch "$LOG_FILE"

log() {
  printf '%s %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*" | tee -a "$LOG_FILE"
}

alert() {
  local message="$1"
  log "ERROR $message"
  if [[ -n "${ALERT_WEBHOOK_URL:-}" ]]; then
    curl -fsS -X POST -H 'Content-Type: application/json' \
      -d "{\"text\":\"blog backup failed: ${message}\"}" \
      "$ALERT_WEBHOOK_URL" >/dev/null || true
  fi
}

fail() {
  alert "$1"
  exit 1
}

mysql_dump() {
  if docker ps --format '{{.Names}}' | grep -qx "$MYSQL_CONTAINER"; then
    docker exec "$MYSQL_CONTAINER" mysqldump \
      -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" \
      --single-transaction --quick --routines --triggers \
      --default-character-set=utf8mb4 --no-tablespaces \
      "$MYSQL_DATABASE"
  else
    mysqldump -h"${MYSQL_HOST:-127.0.0.1}" -P"${MYSQL_PORT:-3306}" \
      -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" \
      --single-transaction --quick --routines --triggers \
      --default-character-set=utf8mb4 --no-tablespaces \
      "$MYSQL_DATABASE"
  fi
}

DB_FILE="$BACKUP_DIR/db_${BATCH}.sql.gz"
UPLOADS_FILE="$BACKUP_DIR/uploads_${BATCH}.tar.gz"
MANIFEST="$BACKUP_DIR/manifest_${BATCH}.sha256"

log "start batch $BATCH"

mysql_dump | gzip -c > "$DB_FILE" || fail "mysqldump failed"

if [[ -d "$UPLOAD_DIR" ]]; then
  tar -C "$UPLOAD_DIR" -czf "$UPLOADS_FILE" . || fail "uploads tar failed"
else
  mkdir -p "$UPLOAD_DIR"
  tar -C "$UPLOAD_DIR" -czf "$UPLOADS_FILE" . || fail "empty uploads tar failed"
fi

[[ -f "$DB_FILE" && -s "$DB_FILE" ]] || fail "db dump missing or empty"
[[ -f "$UPLOADS_FILE" && -s "$UPLOADS_FILE" ]] || fail "uploads archive missing or empty"
gzip -t "$DB_FILE" || fail "db dump gzip -t failed"
gzip -t "$UPLOADS_FILE" || fail "uploads archive gzip -t failed"

CREATE_COUNT="$(gzip -dc "$DB_FILE" | grep -c 'CREATE TABLE' || true)"
[[ "$CREATE_COUNT" -ge 1 ]] || fail "db dump does not contain CREATE TABLE"

(
  cd "$BACKUP_DIR"
  sha256sum "db_${BATCH}.sql.gz" "uploads_${BATCH}.tar.gz" > "manifest_${BATCH}.sha256"
)
[[ -f "$MANIFEST" && -s "$MANIFEST" ]] || fail "manifest missing"

# Rotation happens only after every check above has passed.
find "$BACKUP_DIR" -type f \( -name 'db_*.sql.gz' -o -name 'uploads_*.tar.gz' -o -name 'manifest_*.sha256' \) -mtime +"$RETENTION_DAYS" -print -delete | tee -a "$LOG_FILE" || true

log "ok batch $BATCH db=$DB_FILE uploads=$UPLOADS_FILE manifest=$MANIFEST"
printf '%s\n' "$BATCH"
