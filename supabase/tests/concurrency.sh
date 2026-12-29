#!/usr/bin/env bash
# Real parallel database sessions (not simulated): the rate limit and the
# idempotency key must hold when many requests arrive at the same instant.
# Usage: concurrency.sh <psql command and flags...>   (database already migrated + fixtures loaded)
set -uo pipefail
PSQL=("$@")
PARTNER=22222222-2222-2222-2222-222222222222
fail() { echo "FAIL: $1"; exit 1; }

"${PSQL[@]}" -c "update public.little_taps set created_at = now() - interval '3 hours'" >/dev/null

# Each transaction is held open for 0.4s, so without the per-sender lock every session
# would read the same stale count and all of them would succeed.
# 1) 14 simultaneous taps from one person, each with its own token: exactly 5 may succeed.
OUT=$(mktemp -d)
for i in $(seq 1 14); do
  ( "${PSQL[@]}" -c "begin; set role authenticated; select set_config('request.jwt.claim.sub','$PARTNER',true); select public.send_tap('love', gen_random_uuid()); select pg_sleep(0.4); commit" >/dev/null 2>"$OUT/err$i" && touch "$OUT/ok$i" ) &
done
wait
OK=$(ls "$OUT" | grep -c '^ok' || true)
LIMITED=$(grep -l 'rate_limited' "$OUT"/err* 2>/dev/null | wc -l)
[ "$OK" -eq 5 ] || fail "14 parallel taps: expected exactly 5 to succeed, got $OK"
[ "$LIMITED" -eq 9 ] || fail "14 parallel taps: expected 9 rate-limited, got $LIMITED"
echo "ok   14 simultaneous taps: exactly 5 delivered, 9 rate-limited"

# 2) The same token submitted 10 times at once creates exactly one tap and one notification.
"${PSQL[@]}" -c "update public.little_taps set created_at = now() - interval '3 hours'; delete from public.notifications;" >/dev/null
TOKEN=99999999-0000-0000-0000-000000000001
for i in $(seq 1 10); do
  ( "${PSQL[@]}" -c "begin; set role authenticated; select set_config('request.jwt.claim.sub','$PARTNER',true); select public.send_tap('hug', '$TOKEN'); select pg_sleep(0.4); commit" >/dev/null 2>&1 ) &
done
wait
N=$("${PSQL[@]}" -tA -c "select count(*) from public.little_taps where client_token = '$TOKEN'")
M=$("${PSQL[@]}" -tA -c "select count(*) from public.notifications where notification_type = 'tap'")
[ "$N" = 1 ] || fail "same token x10: expected 1 tap, got $N"
[ "$M" = 1 ] || fail "same token x10: expected 1 notification, got $M"
echo "ok   one tap submitted 10 times at once: 1 tap, 1 notification"

# 3) The release job run by 8 schedulers at once notifies each letter exactly once.
"${PSQL[@]}" -c "delete from public.notifications" >/dev/null
for i in $(seq 1 8); do ( "${PSQL[@]}" -c "select public.release_due_letters()" >/dev/null 2>&1 ) & done
wait
DUP=$("${PSQL[@]}" -tA -c "select count(*) from (select deduplication_key from public.notifications where notification_type='monthsary_letter' group by 1 having count(*) > 1) d")
[ "$DUP" = 0 ] || fail "release job x8: duplicate notifications found"
echo "ok   release job run 8x in parallel: no duplicate notifications"
# 4) Both people submit their memory perspective at the very same instant.
#    Exactly one completion, each person notified once, nobody left "waiting".
OWNER=11111111-1111-1111-1111-111111111111
REL=$("${PSQL[@]}" -tA -c "select rel from test.ctx")
R=aaaaaaaa-0000-4000-8000-000000000001
Q=aaaaaaaa-0000-4000-8000-0000000000a1
"${PSQL[@]}" >/dev/null <<SQL
delete from public.notifications;
insert into public.memory_restorations (id, relationship_id, creator_id, title, static_photo_src, status)
  values ('$R', '$REL', '$OWNER', 'Race', '/photos/IMG_9418.jpg', 'open');
insert into public.restoration_questions (id, restoration_id, question_text, display_order) values ('$Q', '$R', 'Q?', 1);
insert into public.restoration_answers (restoration_id, question_id, author_id, answer_text) values ('$R', '$Q', '$OWNER', 'his'), ('$R', '$Q', '$PARTNER', 'hers');
SQL
for U in $OWNER $PARTNER; do
  ( "${PSQL[@]}" -c "begin; set role authenticated; select set_config('request.jwt.claim.sub','$U',true); select public.submit_perspective('$R'); select pg_sleep(0.4); commit" >/dev/null 2>&1 ) &
done
wait
ST=$("${PSQL[@]}" -tA -c "select status from public.memory_restorations where id = '$R'")
NS=$("${PSQL[@]}" -tA -c "select count(*) from public.restoration_submissions where restoration_id = '$R'")
NR=$("${PSQL[@]}" -tA -c "select count(*) from public.notifications where notification_type = 'restoration_ready'")
[ "$ST" = completed ] || fail "simultaneous submissions: restoration left as '$ST' (both are done, it must be completed)"
[ "$NS" = 2 ] || fail "simultaneous submissions: expected 2 submissions, got $NS"
[ "$NR" = 2 ] || fail "simultaneous submissions: expected exactly 2 notifications, got $NR"
echo "ok   both people submitting at the same instant: completed once, 2 notifications"

# 5) Two people edit the shared caption from the same version at the same instant: exactly one wins.
CO=$(mktemp -d)
for U in $OWNER $PARTNER; do
  ( "${PSQL[@]}" -c "begin; set role authenticated; select set_config('request.jwt.claim.sub','$U',true); select public.update_shared_caption('$R', 0, 'from $U'); select pg_sleep(0.4); commit" >/dev/null 2>"$CO/e$U" && touch "$CO/ok$U" ) &
done
wait
W=$(ls "$CO" | grep -c '^ok' || true)
V=$("${PSQL[@]}" -tA -c "select caption_version from public.memory_restorations where id = '$R'")
[ "$W" = 1 ] || fail "simultaneous caption edits: expected exactly 1 winner, got $W"
[ "$V" = 1 ] || fail "simultaneous caption edits: expected version 1, got $V"
grep -q conflict "$CO"/e* || fail "simultaneous caption edits: the loser was not told about the conflict"
echo "ok   two simultaneous caption edits: one wins, the other gets a conflict (nothing silently lost)"
rm -rf "$CO"

# 6) Both people publish their FIRST diary entry at the very same instant (fresh relationship).
#    The keepsake must be awarded exactly once, and each person told exactly once.
A3=66666666-6666-6666-6666-666666666661
B3=66666666-6666-6666-6666-666666666662
"${PSQL[@]}" >/dev/null <<SQL
insert into auth.users (id, email) values ('$A3', 'saihaj3@example.test'), ('$B3', 'dumbo3@example.test');
SQL
REL3=$("${PSQL[@]}" -tA -c "select public.bootstrap_relationship('saihaj3@example.test', 'dumbo3@example.test', date '2025-01-01')")
for U in $A3 $B3; do
  ( "${PSQL[@]}" -c "begin; set role authenticated; select set_config('request.jwt.claim.sub','$U',true); insert into public.daily_posts (relationship_id, author_id, content, status) values ('$REL3', '$U', 'first', 'published'); select pg_sleep(0.4); commit" >/dev/null 2>&1 ) &
done
wait
NP=$("${PSQL[@]}" -tA -c "select count(*) from public.daily_posts where relationship_id = '$REL3'")
NU=$("${PSQL[@]}" -tA -c "select count(*) from public.unlocked_collectibles where relationship_id = '$REL3' and collectible_id = 'polaroid_camera'")
NN=$("${PSQL[@]}" -tA -c "select count(*) from public.notifications where notification_type = 'collectible' and related_entity_id = (select id from public.unlocked_collectibles where relationship_id = '$REL3')")
[ "$NP" = 2 ] || fail "simultaneous first posts: expected both to be published, got $NP"
[ "$NU" = 1 ] || fail "simultaneous first posts: expected exactly 1 keepsake, got $NU"
[ "$NN" = 2 ] || fail "simultaneous first posts: expected exactly 2 notifications, got $NN"
echo "ok   both people sharing their first moment at the same instant: one keepsake, 2 notifications"

# 7) The shared room: two people save from the same version at the same instant. One wins; nothing is silently lost.
"${PSQL[@]}" -c "begin; set role authenticated; select set_config('request.jwt.claim.sub','$A3',true); select public.save_room_layout(0, '[]'::jsonb); commit" >/dev/null
CR=$(mktemp -d)
for U in $A3 $B3; do
  ( "${PSQL[@]}" -c "begin; set role authenticated; select set_config('request.jwt.claim.sub','$U',true); select public.save_room_layout(1, '[{\"item\":\"sofa\",\"x\":10,\"y\":10}]'::jsonb); select pg_sleep(0.4); commit" >/dev/null 2>"$CR/e$U" && touch "$CR/ok$U" ) &
done
wait
W=$(ls "$CR" | grep -c '^ok' || true)
V=$("${PSQL[@]}" -tA -c "select version from public.room_layouts where relationship_id = '$REL3'")
[ "$W" = 1 ] || fail "simultaneous room saves: expected exactly 1 winner, got $W"
[ "$V" = 2 ] || fail "simultaneous room saves: expected version 2, got $V"
grep -q conflict "$CR"/e* || fail "simultaneous room saves: the loser was not told about the conflict"
echo "ok   two simultaneous room saves: one wins, the other gets a conflict"
rm -rf "$CR"

rm -rf "$OUT"
