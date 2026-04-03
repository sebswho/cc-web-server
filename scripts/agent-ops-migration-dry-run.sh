#!/usr/bin/env bash
set -euo pipefail

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "DATABASE_URL is required for migration dry-run" >&2
  exit 1
fi

echo "[agent-ops] running migration dry-run in rollback transaction..."
psql "${DATABASE_URL}" -v ON_ERROR_STOP=1 <<'SQL'
BEGIN;
\i agent-ops/src/db/migrations/0001_init.sql
ROLLBACK;
SQL

echo "[agent-ops] migration dry-run passed"
