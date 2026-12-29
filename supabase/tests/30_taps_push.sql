\set ON_ERROR_STOP on
\set QUIET on
select rel, owner, partner, stranger from test.ctx \gset
-- clean slate for this phase's counting
delete from public.notifications;

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'partner', true);
select public.send_tap('thinking', '00000000-0000-0000-0000-00000000f001') as tap1 \gset
select test.eq('Dumbo can send a tap', (select count(*) from public.little_taps), 1::bigint);
select test.eq('the recipient was chosen for her: Saihaj',
  (select recipient_id = :'owner'::uuid from public.little_taps), true);
select test.eq('retrying with the same token returns the same tap (no duplicate)',
  public.send_tap('thinking', '00000000-0000-0000-0000-00000000f001') = :'tap1'::uuid, true);
select test.eq('...and still only one tap exists', (select count(*) from public.little_taps), 1::bigint);
select test.refused('unknown tap types are refused', $f$select public.send_tap('spam')$f$);
select test.refused('direct inserts are refused (send_tap is the only way in)',
  format($f$insert into public.little_taps (relationship_id, sender_id, recipient_id, tap_type)
            values (%L, %L, %L, 'love')$f$, :'rel', :'partner', :'owner'));
select test.eq('she can see the tap she sent', (select count(*) from public.little_taps), 1::bigint);
commit;

select test.eq('Saihaj got exactly one notification, worded with her name',
  (select message from public.notifications where recipient_id = :'owner' and notification_type = 'tap'),
  'Dumbo is thinking about you. ❤️');

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'partner', true);
select public.send_tap('hug');
select public.send_tap('kiss');
commit;
select test.eq('more taps while one is unread saved the taps but made NO extra notifications',
  (select count(*) from public.notifications where recipient_id = :'owner' and notification_type = 'tap'), 1::bigint);
select test.eq('...all three taps arrived', (select count(*) from public.little_taps), 3::bigint);

-- After he reads the notification, the next tap notifies again.
update public.notifications set read_at = now();
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'partner', true);
select public.send_tap('missing');
commit;
select test.eq('once read, the next tap notifies again',
  (select count(*) from public.notifications where recipient_id = :'owner' and notification_type = 'tap'), 2::bigint);
select test.eq('hug/kiss/missing wording matches the brief',
  (select array_agg(message order by created_at) from public.notifications where recipient_id = :'owner' and notification_type = 'tap' and message not like '%thinking%'),
  array['You''re being missed a little extra today.']);

-- Rate limit: 5 per minute (4 sent so far in this minute).
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'partner', true);
select public.send_tap('love');
select test.refused('the sixth tap within a minute is refused', $f$select public.send_tap('love')$f$);
commit;
select test.eq('the refused tap was not stored', (select count(*) from public.little_taps where sender_id = :'partner'), 5::bigint);

-- Reading and privacy
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'owner', true);
select test.eq('Saihaj sees the 5 taps sent to him', (select count(*) from public.little_taps), 5::bigint);
update public.little_taps set read_at = now() where tap_type = 'hug';
select test.eq('the recipient can mark a tap read', (select count(*) from public.little_taps where read_at is not null), 1::bigint);
select test.refused('...but cannot change anything else about it', $f$update public.little_taps set tap_type = 'love'$f$);
commit;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'partner', true);
update public.little_taps set read_at = now();
select test.eq('the SENDER cannot mark her own taps as read (that is his to do)',
  (select count(*) from public.little_taps where read_at is not null and tap_type <> 'hug'), 0::bigint);
commit;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'stranger', true);
select test.eq('a stranger sees no taps', (select count(*) from public.little_taps), 0::bigint);
select test.refused('a stranger cannot send taps', $f$select public.send_tap('love')$f$);
commit;
begin;
set local role anon;
select test.refused('anon cannot send taps', $f$select public.send_tap('love')$f$);
select test.refused('anon cannot read taps', 'select * from public.little_taps');
commit;

-- Preferences: switching taps off stops notifications, not the taps themselves.
insert into public.notification_preferences (user_id, taps_enabled) values (:'partner', false)
  on conflict (user_id) do update set taps_enabled = false;
delete from public.little_taps where sender_id = :'owner';
update public.notifications set read_at = now();
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'owner', true);
select public.send_tap('love');
commit;
select test.eq('with taps switched off she gets no notification...',
  (select count(*) from public.notifications where recipient_id = :'partner' and notification_type = 'tap'), 0::bigint);
select test.eq('...but the tap itself is still delivered',
  (select count(*) from public.little_taps where recipient_id = :'partner'), 1::bigint);
update public.notification_preferences set taps_enabled = true where user_id = :'partner';

-- ===== Push subscriptions ================================================
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'partner', true);
insert into public.push_subscriptions (endpoint, p256dh, auth_secret) values ('https://push.example/abc', 'key', 'secret');
select test.eq('she can save her own push subscription', (select count(*) from public.push_subscriptions), 1::bigint);
select test.refused('http endpoints are refused', $f$insert into public.push_subscriptions (endpoint, p256dh, auth_secret) values ('http://push.example/x', 'k', 's')$f$);
select test.refused('the same endpoint cannot be registered twice', $f$insert into public.push_subscriptions (endpoint, p256dh, auth_secret) values ('https://push.example/abc', 'k', 's')$f$);
select test.refused('she cannot register a subscription for him',
  format($f$insert into public.push_subscriptions (user_id, endpoint, p256dh, auth_secret) values (%L, 'https://push.example/zzz', 'k', 's')$f$, :'owner'));
commit;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'owner', true);
select test.eq('he cannot see her subscription (nor its keys)', (select count(*) from public.push_subscriptions), 0::bigint);
delete from public.push_subscriptions;
commit;
select test.eq('his delete attempt removed nothing', (select count(*) from public.push_subscriptions), 1::bigint);
begin;
set local role anon;
select test.refused('anon cannot read subscriptions', 'select * from public.push_subscriptions');
commit;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'owner', true);
select test.refused('clients cannot mark notifications as pushed', $f$update public.notifications set push_sent_at = now()$f$);
commit;
