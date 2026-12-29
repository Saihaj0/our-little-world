-- =============================================================================
-- Our Little World — 0005 little taps, push subscriptions, realtime
--
-- A tap can only be created through send_tap(): it works out the recipient
-- itself (the other member — you cannot choose, so you cannot spam strangers),
-- is idempotent on a client token (double-taps / retries make ONE tap), and is
-- rate limited per sender. Concurrent calls from one person are serialised.
-- =============================================================================

create table public.little_taps (
  id              uuid primary key default gen_random_uuid(),
  relationship_id uuid        not null references public.relationships (id) on delete cascade,
  sender_id       uuid        not null references auth.users (id) on delete cascade,
  recipient_id    uuid        not null references auth.users (id) on delete cascade,
  tap_type        text        not null check (tap_type in ('thinking', 'hug', 'kiss', 'missing', 'love')),
  client_token    uuid,
  created_at      timestamptz not null default now(),
  read_at         timestamptz,
  constraint taps_not_to_self check (sender_id <> recipient_id),
  unique (sender_id, client_token)
);
create index little_taps_recipient_idx on public.little_taps (recipient_id, created_at desc);
create index little_taps_sender_idx    on public.little_taps (sender_id, created_at desc);

revoke all on public.little_taps from anon, authenticated;
grant select on public.little_taps to authenticated;
grant update (read_at) on public.little_taps to authenticated;   -- no insert grant: send_tap() only
alter table public.little_taps enable row level security;

create policy taps_select on public.little_taps
  for select to authenticated
  using (sender_id = (select auth.uid()) or recipient_id = (select auth.uid()));
create policy taps_mark_read on public.little_taps
  for update to authenticated
  using (recipient_id = (select auth.uid()))
  with check (recipient_id = (select auth.uid()));

create or replace function public.send_tap(tap text, token uuid default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me     uuid := (select auth.uid());
  rel    uuid;
  other  uuid;
  tap_id uuid;
  who    text;
  ttl    text;
  msg    text;
begin
  if me is null then raise exception 'not signed in'; end if;
  select m.relationship_id into rel from public.relationship_members m where m.user_id = me;
  if rel is null then raise exception 'not a member'; end if;
  select m.user_id into other from public.relationship_members m
   where m.relationship_id = rel and m.user_id <> me limit 1;
  if other is null then raise exception 'no partner yet'; end if;
  if tap not in ('thinking', 'hug', 'kiss', 'missing', 'love') then raise exception 'unknown tap'; end if;

  -- One sender at a time: makes the rate limit and the idempotency check race-free.
  perform pg_advisory_xact_lock(hashtext('send_tap:' || me::text));

  if token is not null then
    select t.id into tap_id from public.little_taps t where t.sender_id = me and t.client_token = token;
    if found then return tap_id; end if;                 -- a retry: same tap, no new notification
  end if;

  if (select count(*) from public.little_taps t where t.sender_id = me and t.created_at > now() - interval '1 minute') >= 5
     or (select count(*) from public.little_taps t where t.sender_id = me and t.created_at > now() - interval '1 hour') >= 60 then
    raise exception 'rate_limited';
  end if;

  insert into public.little_taps (relationship_id, sender_id, recipient_id, tap_type, client_token)
  values (rel, me, other, tap, token)
  returning id into tap_id;

  select p.display_name into who from public.profiles p where p.id = me;
  select case tap
           when 'thinking' then 'Thinking of you'
           when 'hug'      then 'A little hug'
           when 'kiss'     then 'Kiss delivery'
           when 'missing'  then 'Missing you'
           else 'Little love' end,
         case tap
           when 'thinking' then coalesce(who, 'Someone') || ' is thinking about you. ❤️'
           when 'hug'      then 'Someone wishes they could hug you right now.'
           when 'kiss'     then 'A little kiss delivery from your favourite person.'
           when 'missing'  then 'You''re being missed a little extra today.'
           else 'Just a little reminder that you''re loved.' end
    into ttl, msg;

  -- Never pile notifications up: if one tap notification is still unread from
  -- the last two minutes, the tap is saved (and arrives live) but doesn't add another.
  if not exists (
    select 1 from public.notifications n
     where n.recipient_id = other and n.notification_type = 'tap'
       and n.read_at is null and n.created_at > now() - interval '2 minutes'
  ) then
    perform public.notify(other, me, 'tap', 'taps', ttl, msg, 'tap', tap_id, 'tap:' || tap_id::text);
  end if;

  return tap_id;
end;
$$;
revoke all on function public.send_tap(text, uuid) from public, anon;
grant execute on function public.send_tap(text, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Web Push subscriptions: private to their owner. Only the server's service
-- role (which sends the pushes) can read other people's.
-- ---------------------------------------------------------------------------
create table public.push_subscriptions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint    text        not null unique check (endpoint like 'https://%' and char_length(endpoint) <= 1000),
  p256dh      text        not null check (char_length(p256dh) <= 200),
  auth_secret text        not null check (char_length(auth_secret) <= 100),
  device_info text        check (device_info is null or char_length(device_info) <= 200),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger push_subscriptions_updated_at before update on public.push_subscriptions
  for each row execute function public.set_updated_at();
revoke all on public.push_subscriptions from anon, authenticated;
grant select, delete on public.push_subscriptions to authenticated;
grant insert (user_id, endpoint, p256dh, auth_secret, device_info) on public.push_subscriptions to authenticated;
alter table public.push_subscriptions enable row level security;
create policy push_select on public.push_subscriptions for select to authenticated using (user_id = (select auth.uid()));
create policy push_insert on public.push_subscriptions for insert to authenticated with check (user_id = (select auth.uid()));
create policy push_delete on public.push_subscriptions for delete to authenticated using (user_id = (select auth.uid()));

-- Which notifications have already been pushed (so nothing is ever pushed twice).
alter table public.notifications add column push_sent_at timestamptz;
create index notifications_unpushed_idx on public.notifications (created_at) where push_sent_at is null;

-- ---------------------------------------------------------------------------
-- Realtime (row-level security applies to what each person is told about)
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.notifications, public.little_taps;
  end if;
end $$;
