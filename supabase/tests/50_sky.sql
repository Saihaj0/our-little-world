\set ON_ERROR_STOP on
\set QUIET on
select rel, owner, partner, stranger from test.ctx \gset
delete from public.notifications;

-- ===== Location: voluntary, coarse, validated ============================
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'partner', true);
update public.profiles set city_name = 'Tokyo', timezone = 'Asia/Tokyo', latitude = 35.689487, longitude = 139.691706 where id = :'partner';
select test.eq('coordinates are stored only to about a kilometre',
  (select (latitude, longitude)::text from public.profiles where id = :'partner'), '(35.69,139.69)');
select test.refused('an unknown time zone is refused', format($f$update public.profiles set timezone = 'Mars/Olympus' where id = %L$f$, :'partner'));
select test.refused('a latitude without a longitude is refused', format($f$update public.profiles set longitude = null where id = %L$f$, :'partner'));
select test.refused('out-of-range coordinates are refused', format($f$update public.profiles set latitude = 95, longitude = 10 where id = %L$f$, :'partner'));
commit;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'owner', true);
select test.eq('Saihaj can see the city she chose to share', (select city_name from public.profiles where id = :'partner'), 'Tokyo');
update public.profiles set city_name = 'Hijacked' where id = :'partner';
select test.eq('he cannot change her location', (select city_name from public.profiles where id = :'partner'), 'Tokyo');
commit;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'stranger', true);
select test.eq('a stranger cannot see anyone''s location', (select count(*) from public.profiles where id in (:'owner', :'partner')), 0::bigint);
commit;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'partner', true);
update public.profiles set city_name = null, latitude = null, longitude = null where id = :'partner';
select test.eq('she can stop sharing: city and coordinates are cleared', (select (city_name is null and latitude is null)::text from public.profiles where id = :'partner'), 'true');
commit;

-- ===== Invitations ======================================================
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'owner', true);
select test.refused('invitations cannot be inserted directly',
  format($f$insert into public.sky_invitations (relationship_id, sender_id, recipient_id) values (%L, %L, %L)$f$, :'rel', :'owner', :'partner'));
select public.invite_to_sky() as inv1 \gset
select test.eq('asking again returns the same open invitation', public.invite_to_sky() = :'inv1'::uuid, true);
select test.eq('only one pending invitation exists', (select count(*) from public.sky_invitations where status = 'pending'), 1::bigint);
select test.refused('he cannot accept his own invitation', format($f$select public.respond_to_sky(%L, true)$f$, :'inv1'));
commit;
select test.eq('she got exactly one notification, worded for the brief',
  (select message from public.notifications where recipient_id = :'partner' and notification_type = 'sky_invitation'), 'Saihaj wants to look at the sky with you. 🌙');

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'stranger', true);
select test.refused('a stranger cannot invite', $f$select public.invite_to_sky()$f$);
select test.eq('a stranger cannot see invitations', (select count(*) from public.sky_invitations), 0::bigint);
commit;

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'partner', true);
select public.respond_to_sky(:'inv1', true) as sess1 \gset
select test.eq('accepting creates a session', (select count(*) from public.sky_sessions where id = :'sess1'), 1::bigint);
select test.refused('an answered invitation cannot be answered again', format($f$select public.respond_to_sky(%L, false)$f$, :'inv1'));
commit;
select test.eq('Saihaj is told once that she accepted',
  (select count(*) from public.notifications where recipient_id = :'owner' and notification_type = 'sky_accepted'), 1::bigint);

-- ===== Arriving together completes the session, exactly once ===========
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'owner', true);
select test.eq('one person alone has not completed it', public.join_sky_session(:'sess1'), false);
select test.eq('joining again changes nothing', public.join_sky_session(:'sess1'), false);
commit;
select test.eq('...and it is still open', (select (completed_at is null)::text from public.sky_sessions where id = :'sess1'), 'true');
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'partner', true);
select test.eq('when she arrives too, it completes', public.join_sky_session(:'sess1'), true);
commit;
select completed_at as done_at from public.sky_sessions where id = :'sess1' \gset
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'owner', true);
select public.join_sky_session(:'sess1');
commit;
select test.eq('completion is recorded once and never moves',
  (select completed_at = :'done_at'::timestamptz from public.sky_sessions where id = :'sess1'), true);
select test.eq('two joins recorded', (select count(*) from public.sky_session_joins where session_id = :'sess1'), 2::bigint);
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'stranger', true);
select test.refused('a stranger cannot join a session', format($f$select public.join_sky_session(%L)$f$, :'sess1'));
commit;

-- ===== Decline is silent, expiry is respected ==========================
delete from public.notifications;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'partner', true);
select public.invite_to_sky() as inv2 \gset
commit;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'owner', true);
select test.eq('declining creates no session', public.respond_to_sky(:'inv2', false) is null, true);
commit;
select test.eq('...and nobody is notified of a decline',
  (select count(*) from public.notifications where recipient_id = :'partner' and notification_type <> 'collectible'), 0::bigint);
select test.eq('...the invitation is marked declined', (select status from public.sky_invitations where id = :'inv2'), 'declined');

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'owner', true);
select public.invite_to_sky() as inv3 \gset
commit;
update public.sky_invitations set expires_at = now() - interval '1 minute' where id = :'inv3';
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'partner', true);
select test.refused('an expired invitation cannot be accepted', format($f$select public.respond_to_sky(%L, true)$f$, :'inv3'));
commit;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'owner', true);
select public.invite_to_sky() as inv3b \gset
select test.eq('a new invitation after expiry works, and the old one is marked expired',
  (select status from public.sky_invitations where id = :'inv3'), 'expired');
select test.eq('...with a new id', :'inv3b'::uuid <> :'inv3'::uuid, true);
select public.cancel_sky_invitation(:'inv3b');
select test.eq('the sender can withdraw an invitation', (select status from public.sky_invitations where id = :'inv3b'), 'cancelled');
commit;

-- ===== Both ask at once: it becomes one shared session =================
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'owner', true);
select public.invite_to_sky() as inv4 \gset
commit;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'partner', true);
select test.eq('when she asks too, she accepts his invitation', public.invite_to_sky() = :'inv4'::uuid, true);
select test.eq('...and a session exists', (select count(*) from public.sky_sessions where invitation_id = :'inv4'), 1::bigint);
commit;

-- ===== Rate limit =======================================================
update public.sky_invitations set created_at = now() - interval '3 hours';
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'owner', true);
select public.cancel_sky_invitation(public.invite_to_sky());
select public.cancel_sky_invitation(public.invite_to_sky());
select public.cancel_sky_invitation(public.invite_to_sky());
select public.cancel_sky_invitation(public.invite_to_sky());
select test.refused('a fifth invitation within the hour is refused', $f$select public.invite_to_sky()$f$);
commit;

-- ===== Old sessions can't be joined ====================================
update public.sky_sessions set started_at = now() - interval '5 hours', completed_at = null where id = :'sess1';
delete from public.sky_session_joins;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'owner', true);
select test.refused('a session from hours ago cannot be joined', format($f$select public.join_sky_session(%L)$f$, :'sess1'));
commit;

-- ===== Wishes ===========================================================
delete from public.notifications;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'partner', true);
insert into public.wishes (relationship_id, author_id, content) values (:'rel', :'partner', 'a sample wish for testing') returning id as w1 \gset
select test.refused('a blank wish is refused', format($f$insert into public.wishes (relationship_id, author_id, content) values (%L, %L, '   ')$f$, :'rel', :'partner'));
select test.refused('a wish over 500 characters is refused', format($f$insert into public.wishes (relationship_id, author_id, content) values (%L, %L, %L)$f$, :'rel', :'partner', repeat('x', 501)));
select test.refused('she cannot wish as him', format($f$insert into public.wishes (relationship_id, author_id, content) values (%L, %L, 'x')$f$, :'rel', :'owner'));
insert into public.media_attachments (relationship_id, owner_id, storage_path, media_type, mime_type, file_size, wish_id)
  values (:'rel', :'partner', :'rel' || '/' || :'partner' || '/wish.jpg', 'image', 'image/jpeg', 1000, :'w1');
commit;
select test.eq('he is notified of a new star, once',
  (select count(*) from public.notifications where recipient_id = :'owner' and message = 'Dumbo made a wish upon a star. ⭐'), 1::bigint);

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'owner', true);
select test.eq('he can see her wish and its photo',
  (select (select count(*) from public.wishes) * 10 + (select count(*) from public.media_attachments where wish_id is not null)), 11::bigint);
select test.refused('he cannot rewrite her wish', format($f$update public.wishes set content = 'rewritten' where id = %L$f$, :'w1'));
select test.eq('...her words are unchanged', (select content from public.wishes where id = :'w1'), 'a sample wish for testing');
delete from public.wishes;
select test.eq('he cannot delete her wish', (select count(*) from public.wishes), 1::bigint);
select test.refused('he cannot attach a photo to her wish',
  format($f$insert into public.media_attachments (relationship_id, owner_id, storage_path, media_type, mime_type, file_size, wish_id)
            values (%L, %L, %L, 'image', 'image/jpeg', 10, %L)$f$, :'rel', :'owner', :'rel' || '/' || :'owner' || '/x.jpg', :'w1'));
-- but he CAN mark it as come true, and the time can't be faked
update public.wishes set fulfilled_at = timestamptz '2020-01-01' where id = :'w1';
select test.eq('he can mark her wish as come true',
  (select fulfilled_by = :'owner'::uuid from public.wishes where id = :'w1'), true);
select test.eq('...the time is the real time, not whatever was sent',
  (select fulfilled_at > now() - interval '1 minute' from public.wishes where id = :'w1'), true);
commit;
select test.eq('she is told once that it came true',
  (select count(*) from public.notifications where recipient_id = :'partner' and message = 'Saihaj marked a wish as come true. 🌟'), 1::bigint);
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'partner', true);
select test.refused('she cannot undo HIS marking', format($f$update public.wishes set fulfilled_at = null where id = %L$f$, :'w1'));
commit;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'owner', true);
update public.wishes set fulfilled_at = null where id = :'w1';
update public.wishes set fulfilled_at = now() where id = :'w1';
commit;
select test.eq('un-marking and re-marking does not notify twice',
  (select count(*) from public.notifications where recipient_id = :'partner' and message like '%come true%'), 1::bigint);
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'stranger', true);
select test.eq('a stranger sees no wishes or wish photos',
  (select (select count(*) from public.wishes) + (select count(*) from public.media_attachments where wish_id is not null)), 0::bigint);
commit;
begin;
set local role anon;
select test.refused('anonymous visitors cannot read wishes', 'select * from public.wishes');
select test.refused('anonymous visitors cannot read invitations', 'select * from public.sky_invitations');
commit;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'partner', true);
delete from public.wishes where id = :'w1';
commit;
select test.eq('the author can delete her wish, and its photo goes with it',
  (select (select count(*) from public.wishes) + (select count(*) from public.media_attachments where wish_id = :'w1')), 0::bigint);
