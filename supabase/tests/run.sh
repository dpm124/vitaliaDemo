#!/usr/bin/env bash
# Prueba el SQL de Supabase en un PostgreSQL local (15+). Uso: PGHOST=... PGPORT=... PGUSER=postgres supabase/tests/run.sh
set -euo pipefail
cd "$(dirname "$0")/.."
psql -q -c "drop database if exists econom_test" -c "create database econom_test" >/dev/null
for f in tests/supabase_stub.sql core.sql economy.sql health.sql uni.sql events.sql; do
  psql -q -v ON_ERROR_STOP=1 -d econom_test -f "$f" 2>&1 | { grep -v NOTICE || true; }
done
out=$(psql -q -t -v ON_ERROR_STOP=1 -d econom_test -f tests/rls_test.sql 2>&1) || { echo "$out" | grep -E "FALLO|ERROR"; exit 1; }
echo "$out" | grep -E "ok|TODAS" | sed 's/^.*NOTICE:  /  /'
