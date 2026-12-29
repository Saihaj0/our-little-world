\set ON_ERROR_STOP on
\set QUIET on

-- ---------- tiny assertion helpers ----------
create schema test;
grant usage on schema test to anon, authenticated, service_role;

create function test.eq(label text, actual anyelement, expected anyelement) returns void
language plpgsql as $$
begin
  if actual is distinct from expected then
    raise exception 'FAIL: % (expected %, got %)', label, expected, actual;
  end if;
  raise notice 'ok   %', label;
end $$;

-- Runs a statement that must be REFUSED. Passes only if it raises an error.
create function test.refused(label text, stmt text) returns void
language plpgsql as $$
begin
  begin
    execute stmt;
  exception when others then
    raise notice 'ok   % (refused: %)', label, sqlerrm;
    return;
  end;
  raise exception 'FAIL: % (statement was allowed)', label;
end $$;
grant execute on all functions in schema test to anon, authenticated, service_role;

-- ---------- fixtures (as superuser) ----------
insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'saihaj@example.test'),
  ('22222222-2222-2222-2222-222222222222', 'dumbo@example.test'),
  ('33333333-3333-3333-3333-333333333333', 'stranger@example.test');

select public.bootstrap_relationship('saihaj@example.test', 'dumbo@example.test', date '2020-01-15') as rel \gset
select public.bootstrap_relationship('saihaj@example.test', 'dumbo@example.test', date '2020-01-15');
select test.eq('bootstrap is idempotent (one relationship)',
  (select count(*) from public.relationships), 1::bigint);

insert into public.monthsary_letters
  (relationship_id, author_id, milestone_number, title, content, unlock_at, publication_status) values
  (:'rel', '11111111-1111-1111-1111-111111111111', 1, 'Released', 'hello released', now() - interval '1 day',  'published'),
  (:'rel', '11111111-1111-1111-1111-111111111111', 2, 'Draft',    'secret draft',   now() - interval '1 day',  'draft'),
  (:'rel', '11111111-1111-1111-1111-111111111111', 3, 'Locked',   'secret future',  now() + interval '30 days','published');
select id as draft_id  from public.monthsary_letters where milestone_number = 2 \gset
select id as locked_id from public.monthsary_letters where milestone_number = 3 \gset
select id as released_id from public.monthsary_letters where milestone_number = 1 \gset

select test.refused('an empty letter cannot be published',
  format($f$insert into public.monthsary_letters (relationship_id, author_id, milestone_number, content, unlock_at, publication_status)
            values (%L, '11111111-1111-1111-1111-111111111111', 9, '   ', now(), 'published')$f$, :'rel'));
select test.refused('two letters cannot share a milestone',
  format($f$insert into public.monthsary_letters (relationship_id, author_id, milestone_number, content, unlock_at)
            values (%L, '11111111-1111-1111-1111-111111111111', 1, 'dup', now())$f$, :'rel'));
select test.refused('a third member cannot join the relationship',
  format($f$insert into public.relationship_members (relationship_id, user_id, role)
            values (%L, '33333333-3333-3333-3333-333333333333', 'partner')$f$, :'rel'));

-- =====================================================================
-- Dumbo (partner)
-- =====================================================================
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);

select test.eq('partner sees ONLY the released letter',
  (select array_agg(title order by milestone_number) from public.monthsary_letters), array['Released']);
select test.eq('partner cannot find draft/locked content by searching',
  (select count(*) from public.monthsary_letters where content like 'secret%'), 0::bigint);
select test.refused('partner cannot write a letter',
  format($f$insert into public.monthsary_letters (relationship_id, author_id, milestone_number, content, unlock_at, publication_status)
            values (%L, '22222222-2222-2222-2222-222222222222', 20, 'x', now(), 'published')$f$, :'rel'));
update public.monthsary_letters set content = 'tampered';
select test.eq('partner update changes nothing',
  (select content from public.monthsary_letters where milestone_number = 1), 'hello released');
delete from public.monthsary_letters;
select test.eq('partner delete removes nothing', (select count(*) from public.monthsary_letters), 1::bigint);

select test.eq('partner may learn the next unlock time (a date, not content)',
  public.next_letter_unlock(:'rel') > now(), true);
select test.refused('partner cannot mark a hidden (draft) letter as opened',
  format('insert into public.letter_reads (letter_id) values (%L)', :'draft_id'));
select test.refused('partner cannot mark a locked letter as opened',
  format('insert into public.letter_reads (letter_id) values (%L)', :'locked_id'));
insert into public.letter_reads (letter_id) values (:'released_id');
select test.eq('partner can mark a released letter opened', (select count(*) from public.letter_reads), 1::bigint);
select test.refused('partner cannot forge someone else''s read',
  format($f$insert into public.letter_reads (letter_id, user_id) values (%L, '11111111-1111-1111-1111-111111111111')$f$, :'released_id'));
select test.refused('partner cannot run the release job', 'select public.release_due_letters()');
select test.refused('partner cannot run bootstrap', $f$select public.bootstrap_relationship('a','b',current_date)$f$);
select test.refused('partner cannot create a relationship', 'insert into public.relationships default values');
select test.refused('partner cannot add members',
  format($f$insert into public.relationship_members (relationship_id, user_id, role)
            values (%L, '33333333-3333-3333-3333-333333333333', 'owner')$f$, :'rel'));
select test.eq('partner can read both profiles', (select count(*) from public.profiles), 2::bigint);
update public.profiles set display_name = 'hacked' where id = '11111111-1111-1111-1111-111111111111';
select test.eq('partner cannot edit the other person''s profile',
  (select display_name from public.profiles where id = '11111111-1111-1111-1111-111111111111'), 'Saihaj');
update public.profiles set city_name = 'Pune' where id = '22222222-2222-2222-2222-222222222222';
select test.eq('partner can edit her own city',
  (select city_name from public.profiles where id = '22222222-2222-2222-2222-222222222222'), 'Pune');
select test.refused('partner cannot change her own role',
  $f$update public.profiles set role = 'owner' where id = '22222222-2222-2222-2222-222222222222'$f$);
commit;

-- =====================================================================
-- Saihaj (owner)
-- =====================================================================
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);

select test.eq('owner sees all three letters (drafts + locked)',
  (select count(*) from public.monthsary_letters), 3::bigint);
insert into public.monthsary_letters (relationship_id, author_id, milestone_number, title, content, unlock_at)
  values (:'rel', '11111111-1111-1111-1111-111111111111', 4, 'New', 'a new one', now() + interval '1 day');
select test.eq('owner can create a letter (default = draft)',
  (select publication_status from public.monthsary_letters where milestone_number = 4), 'draft');
update public.monthsary_letters set publication_status = 'published' where milestone_number = 4;
select test.eq('publishing stamps published_at',
  (select published_at is not null from public.monthsary_letters where milestone_number = 4), true);
select test.refused('owner cannot write a letter as someone else',
  format($f$insert into public.monthsary_letters (relationship_id, author_id, milestone_number, content, unlock_at)
            values (%L, '22222222-2222-2222-2222-222222222222', 30, 'x', now())$f$, :'rel'));
select test.refused('owner cannot reassign the author',
  $f$update public.monthsary_letters set author_id = '22222222-2222-2222-2222-222222222222' where milestone_number = 4$f$);
select test.eq('anniversary flag is derived (12 = yes, 1 = no)',
  (select array_agg(is_anniversary order by milestone_number) from public.monthsary_letters where milestone_number in (1,3)),
  array[false, false]);
commit;

-- =====================================================================
-- A stranger who somehow has an account (sign-ups should be disabled, but
-- the database must hold even if one slips through).
-- =====================================================================
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true);
select test.eq('stranger sees no letters',       (select count(*) from public.monthsary_letters), 0::bigint);
select test.eq('stranger sees no profiles',      (select count(*) from public.profiles), 0::bigint);
select test.eq('stranger sees no relationship',  (select count(*) from public.relationships), 0::bigint);
select test.eq('stranger sees no members',       (select count(*) from public.relationship_members), 0::bigint);
select test.eq('stranger gets no unlock date',   public.next_letter_unlock(:'rel') is null, true);
select test.refused('stranger cannot write a letter into the relationship',
  format($f$insert into public.monthsary_letters (relationship_id, author_id, milestone_number, content, unlock_at)
            values (%L, '33333333-3333-3333-3333-333333333333', 40, 'x', now())$f$, :'rel'));
commit;

-- =====================================================================
-- Anonymous visitors (no login at all)
-- =====================================================================
begin;
set local role anon;
select test.refused('anon cannot read letters',       'select * from public.monthsary_letters');
select test.refused('anon cannot read profiles',      'select * from public.profiles');
select test.refused('anon cannot read notifications', 'select * from public.notifications');
select test.refused('anon cannot read members',       'select * from public.relationship_members');
commit;

-- =====================================================================
-- Release job + notifications (service role = the scheduler)
-- =====================================================================
begin;
set local role service_role;
select test.eq('release job notifies once, for the one released letter',
  public.release_due_letters(), 1);
select test.eq('release job is idempotent (second run adds nothing)',
  public.release_due_letters(), 0);
commit;

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);
select test.eq('Dumbo got exactly one letter notification',
  (select count(*) from public.notifications where notification_type = 'monthsary_letter'), 1::bigint);
select test.eq('notification text is the agreed message',
  (select message from public.notifications limit 1), 'Dumbo, a new little letter is waiting for you. 💌');
update public.notifications set read_at = now();
select test.eq('Dumbo can mark it read', (select read_at is not null from public.notifications limit 1), true);
select test.refused('Dumbo cannot rewrite a notification''s text',
  $f$update public.notifications set message = 'edited'$f$);
select test.refused('Dumbo cannot create notifications',
  $f$insert into public.notifications (recipient_id, notification_type, title, message)
     values ('11111111-1111-1111-1111-111111111111', 'x', 'x', 'x')$f$);
commit;

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
select test.eq('Saihaj does not see Dumbo''s notifications',
  (select count(*) from public.notifications), 0::bigint);
commit;

-- =====================================================================
-- Server-side unlocking: a letter set to unlock a few seconds from now must
-- stay invisible, then appear on its own — decided by the DATABASE clock.
-- =====================================================================
insert into public.monthsary_letters
  (relationship_id, author_id, milestone_number, title, content, unlock_at, publication_status)
  values (:'rel', '11111111-1111-1111-1111-111111111111', 50, 'Soon', 'almost', now() + interval '3 seconds', 'published');

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);
select test.eq('before its time, a letter is invisible to the partner',
  (select count(*) from public.monthsary_letters where milestone_number = 50), 0::bigint);
commit;

select pg_sleep(4);

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);
select test.eq('after its time, the same letter becomes readable',
  (select count(*) from public.monthsary_letters where milestone_number = 50), 1::bigint);
commit;

\echo
\echo ALL DATABASE TESTS PASSED
