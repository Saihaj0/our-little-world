#!/usr/bin/env bash
# Applies every migration to a throw-away Postgres, then runs each numbered
# test file in order. Needs PostgreSQL server binaries. Run: npm run test:db
set -euo pipefail
cd "$(dirname "$0")/../.."

PGBIN="$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)"
[ -n "$PGBIN" ] || { echo "PostgreSQL server binaries not found."; exit 1; }

DIR="$(mktemp -d)"; PORT=54329
chmod 755 "$DIR"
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

TOTAL=0
for t in supabase/tests/[0-9]*.sql; do
  OUT="$("${PSQL[@]}" -f "$t" 2>&1)" || { echo "$OUT" | grep -E "FAIL|ERROR" | head; echo "DATABASE TESTS FAILED in $t"; exit 1; }
  N=$(echo "$OUT" | grep -c 'NOTICE:  ok' || true)
  echo "• $(basename "$t"): $N checks passed"
  [ "${VERBOSE:-}" = 1 ] && echo "$OUT" | sed -n 's/.*NOTICE:  //p'
  TOTAL=$((TOTAL + N))
done
CONC="$(bash supabase/tests/concurrency.sh "${PSQL[@]}" 2>&1)" || { echo "$CONC"; echo "CONCURRENCY TESTS FAILED"; exit 1; }
echo "$CONC" | sed 's/^/• /'
TOTAL=$((TOTAL + $(echo "$CONC" | grep -c '^ok')))
echo "$TOTAL checks passed"
echo "ALL DATABASE TESTS PASSED"
