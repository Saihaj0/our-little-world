#!/usr/bin/env bash
# Proves the old shared-password cookie does NOT work once Supabase mode is on.
# Usage: bash scripts/smoke-legacy-bypass.sh
# It starts two throwaway dev servers one after the other (ports 3112 then 3113).
set -u
export SITE_PASSWORD=testpassword123 SESSION_SECRET=testsecret-testsecret-testsecret-1234
fail=0
npm run dev -- -p 3112 >/tmp/bypass-a.log 2>&1 & A=$!
sleep 10
TOKEN=$(curl -s -i --noproxy '*' -X POST -H 'content-type: application/json' -d "{\"password\":\"$SITE_PASSWORD\"}" localhost:3112/api/auth/login | grep -i set-cookie | sed -E 's/.*olw_session=([^;]*);.*/\1/' | tr -d '\r')
[ -n "$TOKEN" ] || { echo "could not obtain a legacy cookie"; kill $A; exit 1; }
code=$(curl -s -o /dev/null -w '%{http_code}' --noproxy '*' -H "Cookie: olw_session=$TOKEN" localhost:3112/)
echo "legacy mode, valid cookie, /  -> $code (expect 200)"; [ "$code" = 200 ] || fail=1
pkill -P $A; kill $A 2>/dev/null; sleep 2; rm -rf .next
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:9 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_fake SAIHAJ_EMAIL=a@example.com DUMBO_EMAIL=b@example.com npm run dev -- -p 3113 >/tmp/bypass-b.log 2>&1 & B=$!
sleep 10
for p in / /diary /sky /characters /monthsary /replies /restoration /taps /settings; do
  r=$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' --noproxy '*' -H "Cookie: olw_session=$TOKEN" localhost:3113$p)
  echo "supabase mode, legacy cookie, $p -> $r (expect 307 .../welcome)"
  case "$r" in "307 http://localhost:3113/welcome") ;; *) fail=1 ;; esac
done
pkill -P $B; kill $B 2>/dev/null
[ $fail = 0 ] && echo "PASS" || { echo "FAIL"; exit 1; }
