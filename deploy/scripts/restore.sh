#!/usr/bin/env bash
set -euo pipefail
umask 077

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
BACKUP_DIR="${BACKUP_DIR:-$ROOT/backups}"
UPLOAD_DIR="${UPLOAD_DIR:-$ROOT/backend/uploads}"
MYSQL_CONTAINER="${MYSQL_CONTAINER:-blog_mvp_mysql}"
MYSQL_USER="${MYSQL_USER:-blog_user}"
MYSQL_PASSWORD="${MYSQL_PASSWORD:-blog_pass_change_me}"
MYSQL_DATABASE="${MYSQL_DATABASE:-blog_mvp}"
BATCH="${1:-}"

if [[ -z "$BATCH" ]]; then
  echo "usage: restore.sh <batch>" >&2
  exit 1
fi

MANIFEST="$BACKUP_DIR/manifest_${BATCH}.sha256"
DB_FILE="$BACKUP_DIR/db_${BATCH}.sql.gz"
UPLOADS_FILE="$BACKUP_DIR/uploads_${BATCH}.tar.gz"

[[ -f "$MANIFEST" ]] || { echo "manifest missing: $MANIFEST" >&2; exit 1; }
[[ -f "$DB_FILE" ]] || { echo "db dump missing: $DB_FILE" >&2; exit 1; }
[[ -f "$UPLOADS_FILE" ]] || { echo "uploads archive missing: $UPLOADS_FILE" >&2; exit 1; }

(
  cd "$BACKUP_DIR"
  sha256sum -c "manifest_${BATCH}.sha256"
) || { echo "sha256 check failed, abort restore" >&2; exit 1; }

mysql_import() {
  if docker ps --format '{{.Names}}' | grep -qx "$MYSQL_CONTAINER"; then
    gzip -dc "$DB_FILE" | docker exec -i "$MYSQL_CONTAINER" mysql \
      -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" \
      --default-character-set=utf8mb4 \
      "$MYSQL_DATABASE"
  else
    gzip -dc "$DB_FILE" | mysql -h"${MYSQL_HOST:-127.0.0.1}" -P"${MYSQL_PORT:-3306}" \
      -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" \
      --default-character-set=utf8mb4 \
      "$MYSQL_DATABASE"
  fi
}

mkdir -p "$UPLOAD_DIR"
mysql_import
find "$UPLOAD_DIR" -mindepth 1 -maxdepth 1 ! -name '.gitkeep' -exec rm -rf {} +
tar -C "$UPLOAD_DIR" -xzf "$UPLOADS_FILE"
echo "restore ok batch=$BATCH database=$MYSQL_DATABASE upload_dir=$UPLOAD_DIR"
