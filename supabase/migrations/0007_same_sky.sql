-- =============================================================================
-- Our Little World — 0007 Same Sky, Different Places
--
-- • Location is voluntary and coarse: a city name, a time zone and OPTIONAL
--   coordinates, rounded to ~1 km. No GPS, no tracking. Clearing the city
--   removes the person's location from the page entirely.
-- • sky_invitations / sky_sessions / sky_session_joins are written ONLY through
--   functions (no direct DML), so every rule below holds whatever the client does.
-- • wishes: little stars. Either person can mark one as come true; only the
--   author can change its words.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Profiles: validate the time zone and keep coordinates coarse.
-- ---------------------------------------------------------------------------
create or replace function public.profiles_location_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if not exists (select 1 from pg_catalog.pg_timezone_names n where n.name = new.timezone) then
      raise exception 'unknown time zone';
    end if;
  elsif new.timezone is distinct from old.timezone then
    if not exists (select 1 from pg_catalog.pg_timezone_names n where n.name = new.timezone) then
      raise exception 'unknown time zone';
    end if;
  end if;
  -- Approximate only: two decimals is roughly a kilometre.
  if new.latitude  is not null then new.latitude  = round(new.latitude::numeric, 2)::double precision; end if;
  if new.longitude is not null then new.longitude = round(new.longitude::numeric, 2)::double precision; end if;
  -- Coordinates only make sense as a pair.
  if (new.latitude is null) <> (new.longitude is null) then
    raise exception 'latitude and longitude go together';
  end if;
  return new;
end;
$$;
create trigger profiles_location_guard before insert or update on public.profiles
  for each row execute function public.profiles_location_guard();

-- ---------------------------------------------------------------------------
-- Stargazing invitations
-- ---------------------------------------------------------------------------
create table public.sky_invitations (
  id              uuid primary key default gen_random_uuid(),
  relationship_id uuid        not null references public.relationships (id) on delete cascade,
  sender_id       uuid        not null references auth.users (id) on delete cascade,
  recipient_id    uuid        not null references auth.users (id) on delete cascade,
  status          text        not null default 'pending'
                    check (status in ('pending', 'accepted', 'declined', 'expired', 'cancelled')),
  created_at      timestamptz not null default now(),
  expires_at      timestamptz not null default now() + interval '2 hours',
  accepted_at     timestamptz,
  constraint sky_inv_distinct check (sender_id <> recipient_id)
);
-- At most one open invitation from a person at a time.
create unique index sky_inv_one_pending on public.sky_invitations (sender_id) where status = 'pending';
create index sky_inv_rel_idx on public.sky_invitations (relationship_id, created_at desc);

create table public.sky_sessions (
  id              uuid primary key default gen_random_uuid(),
  invitation_id   uuid        not null unique references public.sky_invitations (id) on delete cascade,
  relationship_id uuid        not null references public.relationships (id) on delete cascade,
  started_at      timestamptz not null default now(),
  completed_at    timestamptz
);
create table public.sky_session_joins (
  session_id uuid        not null references public.sky_sessions (id) on delete cascade,
  user_id    uuid        not null references auth.users (id) on delete cascade,
  joined_at  timestamptz not null default now(),
  primary key (session_id, user_id)
);

revoke all on public.sky_invitations, public.sky_sessions, public.sky_session_joins from anon, authenticated;
grant select on public.sky_invitations, public.sky_sessions, public.sky_session_joins to authenticated;
alter table public.sky_invitations  enable row level security;
alter table public.sky_sessions     enable row level security;
alter table public.sky_session_joins enable row level security;
create policy sky_inv_select  on public.sky_invitations  for select to authenticated using (public.is_member(relationship_id));
create policy sky_ses_select  on public.sky_sessions    for select to authenticated using (public.is_member(relationship_id));
create policy sky_join_select on public.sky_session_joins for select to authenticated
  using (exists (select 1 from public.sky_sessions s where s.id = session_id and public.is_member(s.relationship_id)));

-- Shared helper: who is "the other one" for the caller, and in which relationship.
create or replace function public.sky_context(out me uuid, out rel uuid, out other uuid, out my_name text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  me := (select auth.uid());
  select m.relationship_id into rel from public.relationship_members m where m.user_id = me limit 1;
  if rel is null then raise exception 'not_a_member'; end if;
  select m.user_id into other from public.relationship_members m where m.relationship_id = rel and m.user_id <> me limit 1;
  select p.display_name into my_name from public.profiles p where p.id = me;
end;
$$;
revoke all on function public.sky_context() from public, anon, authenticated;

-- "Look at the sky with me": idempotent, rate-limited, and mutual-aware.
create or replace function public.invite_to_sky()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record; inv uuid; theirs uuid; recent integer;
begin
  select * into c from public.sky_context();
  if c.other is null then raise exception 'no_partner'; end if;
  perform pg_advisory_xact_lock(hashtext('sky:' || c.rel::text));

  update public.sky_invitations set status = 'expired'
   where relationship_id = c.rel and status = 'pending' and expires_at <= now();

  -- If they already asked me, then we both want this: accept it.
  select i.id into theirs from public.sky_invitations i
   where i.relationship_id = c.rel and i.sender_id = c.other and i.status = 'pending' and i.expires_at > now() limit 1;
  if theirs is not null then
    perform public.respond_to_sky(theirs, true);
    return theirs;
  end if;

  select i.id into inv from public.sky_invitations i
   where i.sender_id = c.me and i.status = 'pending' and i.expires_at > now() limit 1;
  if inv is not null then return inv; end if;

  select count(*) into recent from public.sky_invitations i
   where i.sender_id = c.me and i.created_at > now() - interval '1 hour';
  if recent >= 4 then raise exception 'rate_limited'; end if;

  insert into public.sky_invitations (relationship_id, sender_id, recipient_id)
  values (c.rel, c.me, c.other) returning id into inv;
  perform public.notify(c.other, c.me, 'sky_invitation', 'sky', 'Look at the sky with me',
    coalesce(c.my_name, 'Someone') || ' wants to look at the sky with you. 🌙', 'sky_invitation', inv, 'sky:' || inv::text);
  return inv;
end;
$$;

-- Accept or decline. Returns the session id when accepted. Declining tells nobody
-- (no notification) — there's no pressure to say yes.
create or replace function public.respond_to_sky(inv uuid, accept boolean)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record; i public.sky_invitations; sess uuid;
begin
  select * into c from public.sky_context();
  select * into i from public.sky_invitations where id = inv for update;
  if not found or i.recipient_id <> c.me then raise exception 'not_found'; end if;
  if i.status <> 'pending' then raise exception 'not_pending'; end if;
  if i.expires_at <= now() then
    update public.sky_invitations set status = 'expired' where id = inv;
    raise exception 'expired';
  end if;
  if not accept then
    update public.sky_invitations set status = 'declined' where id = inv;
    return null;
  end if;
  update public.sky_invitations set status = 'accepted', accepted_at = now() where id = inv;
  insert into public.sky_sessions (invitation_id, relationship_id) values (inv, i.relationship_id) returning id into sess;
  perform public.notify(i.sender_id, c.me, 'sky_accepted', 'sky', 'Under the same sky',
    coalesce(c.my_name, 'Someone') || ' is looking at the sky with you. 🌙', 'sky_session', sess, 'sky-accepted:' || inv::text);
  return sess;
end;
$$;

create or replace function public.cancel_sky_invitation(inv uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.sky_invitations set status = 'cancelled'
   where id = inv and sender_id = (select auth.uid()) and status = 'pending';
end;
$$;

-- Each person "arrives" in the sky. When both have arrived, the session is complete
-- (that is what later unlocks the stargazing collectible — exactly once).
create or replace function public.join_sky_session(sess uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid()); s public.sky_sessions; joined integer;
begin
  select * into s from public.sky_sessions where id = sess for update;
  if not found or not public.is_member(s.relationship_id) then raise exception 'not_found'; end if;
  if s.started_at < now() - interval '3 hours' and s.completed_at is null then raise exception 'session_over'; end if;
  insert into public.sky_session_joins (session_id, user_id) values (sess, me) on conflict do nothing;
  select count(*) into joined from public.sky_session_joins where session_id = sess;
  if joined >= 2 and s.completed_at is null then
    update public.sky_sessions set completed_at = now() where id = sess;
    return true;
  end if;
  return s.completed_at is not null;
end;
$$;

revoke all on function public.invite_to_sky(), public.respond_to_sky(uuid, boolean),
  public.cancel_sky_invitation(uuid), public.join_sky_session(uuid) from public, anon;
grant execute on function public.invite_to_sky(), public.respond_to_sky(uuid, boolean),
  public.cancel_sky_invitation(uuid), public.join_sky_session(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Wishes
-- ---------------------------------------------------------------------------
create table public.wishes (
  id              uuid primary key default gen_random_uuid(),
  relationship_id uuid        not null references public.relationships (id) on delete cascade,
  author_id       uuid        not null references auth.users (id) on delete cascade,
  content         text        not null check (char_length(btrim(content)) between 1 and 500),
  client_token    uuid,
  fulfilled_at    timestamptz,
  fulfilled_by    uuid        references auth.users (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (author_id, client_token)
);
create index wishes_rel_idx on public.wishes (relationship_id, created_at);

create or replace function public.wishes_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
declare me uuid := (select auth.uid());
begin
  new.updated_at = now();
  if tg_op = 'UPDATE' and me is not null then
    -- Only the author can change the words; either person can mark it come true.
    if new.content is distinct from old.content and old.author_id <> me then
      raise exception 'only the author can change a wish''s words';
    end if;
    if new.fulfilled_at is distinct from old.fulfilled_at then
      if new.fulfilled_at is not null then
        new.fulfilled_at = now(); new.fulfilled_by = me;
      elsif old.fulfilled_by is distinct from me then
        raise exception 'only the person who marked it can undo it';
      else
        new.fulfilled_by = null;
      end if;
    end if;
  end if;
  return new;
end;
$$;
create trigger wishes_before_write before insert or update on public.wishes
  for each row execute function public.wishes_before_write();

create or replace function public.wishes_after_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare other uuid; who text;
begin
  if tg_op = 'INSERT' then
    select m.user_id into other from public.relationship_members m where m.relationship_id = new.relationship_id and m.user_id <> new.author_id limit 1;
    select p.display_name into who from public.profiles p where p.id = new.author_id;
    if other is not null then
      perform public.notify(other, new.author_id, 'wish', 'sky', 'A new star',
        coalesce(who, 'Someone') || ' made a wish upon a star. ⭐', 'wish', new.id, 'wish:' || new.id::text);
    end if;
  elsif new.fulfilled_at is not null and old.fulfilled_at is null and new.fulfilled_by is not null then
    select m.user_id into other from public.relationship_members m where m.relationship_id = new.relationship_id and m.user_id <> new.fulfilled_by limit 1;
    select p.display_name into who from public.profiles p where p.id = new.fulfilled_by;
    if other is not null then
      perform public.notify(other, new.fulfilled_by, 'wish', 'sky', 'A wish came true',
        coalesce(who, 'Someone') || ' marked a wish as come true. 🌟', 'wish', new.id, 'wish-fulfilled:' || new.id::text);
    end if;
  end if;
  return new;
end;
$$;
create trigger wishes_after_write after insert or update on public.wishes
  for each row execute function public.wishes_after_write();

revoke all on public.wishes from anon, authenticated;
grant select, delete on public.wishes to authenticated;
grant insert (relationship_id, author_id, content, client_token) on public.wishes to authenticated;
grant update (content, fulfilled_at) on public.wishes to authenticated;
alter table public.wishes enable row level security;
create policy wishes_select on public.wishes for select to authenticated using (public.is_member(relationship_id));
create policy wishes_insert on public.wishes for insert to authenticated
  with check (author_id = (select auth.uid()) and public.is_member(relationship_id));
create policy wishes_update on public.wishes for update to authenticated
  using (public.is_member(relationship_id)) with check (public.is_member(relationship_id));
create policy wishes_delete on public.wishes for delete to authenticated using (author_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- An optional photograph on a wish (real foreign key; the author attaches it)
-- ---------------------------------------------------------------------------
alter table public.media_attachments add column wish_id uuid references public.wishes (id) on delete cascade;
create index media_wish_idx on public.media_attachments (wish_id);
alter table public.media_attachments drop constraint media_one_parent;
alter table public.media_attachments add constraint media_one_parent
  check ((reply_id is not null)::int + (letter_id is not null)::int + (post_id is not null)::int + (wish_id is not null)::int = 1);
grant insert (wish_id) on public.media_attachments to authenticated;

drop policy media_select on public.media_attachments;
create policy media_select on public.media_attachments
  for select to authenticated
  using (
    public.is_member(relationship_id)
    and (
      owner_id = (select auth.uid())
      or (reply_id  is not null and exists (select 1 from public.replies r           where r.id = reply_id))
      or (letter_id is not null and exists (select 1 from public.monthsary_letters l where l.id = letter_id))
      or (post_id   is not null and exists (select 1 from public.daily_posts p       where p.id = post_id))
      or (wish_id   is not null and exists (select 1 from public.wishes w            where w.id = wish_id))
    )
  );
drop policy media_insert on public.media_attachments;
create policy media_insert on public.media_attachments
  for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and public.is_member(relationship_id)
    and (
      (reply_id is not null and exists (
        select 1 from public.replies r
        where r.id = reply_id and r.author_id = (select auth.uid())
          and r.relationship_id = media_attachments.relationship_id))
      or (letter_id is not null and public.is_owner(relationship_id) and exists (
        select 1 from public.monthsary_letters l
        where l.id = letter_id and l.relationship_id = media_attachments.relationship_id))
      or (post_id is not null and exists (
        select 1 from public.daily_posts p
        where p.id = post_id and p.author_id = (select auth.uid())
          and p.relationship_id = media_attachments.relationship_id))
      or (wish_id is not null and exists (
        select 1 from public.wishes w
        where w.id = wish_id and w.author_id = (select auth.uid())
          and w.relationship_id = media_attachments.relationship_id))
    )
  );

-- Realtime
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.sky_invitations;
    alter publication supabase_realtime add table public.sky_sessions;
    alter publication supabase_realtime add table public.sky_session_joins;
    alter publication supabase_realtime add table public.wishes;
  end if;
end $$;
