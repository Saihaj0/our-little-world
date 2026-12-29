#!/usr/bin/env bash
# Applies the migrations to a throw-away Postgres and runs the security tests.
# Needs PostgreSQL server binaries (e.g. apt install postgresql). Run: npm run test:db
set -euo pipefail
cd "$(dirname "$0")/../.."

PGBIN="$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)"
[ -n "$PGBIN" ] || { echo "PostgreSQL server binaries not found."; exit 1; }

DIR="$(mktemp -d)"; PORT=54329
chmod 755 "$DIR"
# Postgres refuses to run as root; hand it to the postgres user if we are root.
RUN=""; if [ "$(id -u)" = 0 ]; then chown postgres "$DIR"; RUN="runuser -u postgres --"; fi
cleanup() { $RUN "$PGBIN/pg_ctl" -D "$DIR/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DIR"; }
trap cleanup EXIT

$RUN "$PGBIN/initdb" -D "$DIR/data" -A trust -U postgres >/dev/null
$RUN "$PGBIN/pg_ctl" -D "$DIR/data" -o "-p $PORT -k /tmp" -l "$DIR/log" -w start >/dev/null
PSQL=(psql -h /tmp -p $PORT -U postgres -v ON_ERROR_STOP=1 -q -t -A)

"${PSQL[@]}" -c "create database olw" >/dev/null
PSQL+=(-d olw)
"${PSQL[@]}" -f supabase/tests/stub_supabase.sql
for m in supabase/migrations/*.sql; do echo "• applying $m"; "${PSQL[@]}" -f "$m"; done
OUT="$("${PSQL[@]}" -f supabase/tests/rls_test.sql 2>&1)" || { echo "$OUT" | grep -E "FAIL|ERROR" | head; echo "DATABASE TESTS FAILED"; exit 1; }
echo "$OUT" | sed -n -e 's/^psql:[^ ]* NOTICE:  //p' -e 's/^NOTICE:  //p' | grep '^ok' | sed 's/ (refused:.*//'
echo "$OUT" | grep -c '^psql:.*NOTICE:  ok' | xargs -I{} echo "{} checks passed"
echo "ALL DATABASE TESTS PASSED"
