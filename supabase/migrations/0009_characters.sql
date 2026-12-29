-- =============================================================================
-- Our Little World — 0009 Our Little Characters: profiles, collectibles, the room
--
--  * character_profiles  each person dresses their own little bear (validated lists)
--  * collectible_catalog the keepsakes that exist, and the REAL event that unlocks each
--  * unlocked_collectibles  one row per keepsake per relationship — unique, so a
--                        refresh, a retry or a race can never award twice
--  * room_layouts        the shared room, saved with optimistic concurrency
--
-- Keepsakes are awarded ONLY by triggers/functions reacting to a real event that
-- is already recorded in the database (a published diary entry, a completed
-- restoration, ...). There is no client-callable "award" door at all.
-- =============================================================================

-- A notification preference for keepsakes -------------------------------------
alter table public.notification_preferences add column collectibles_enabled boolean not null default true;
grant update (collectibles_enabled) on public.notification_preferences to authenticated;
grant insert (collectibles_enabled) on public.notification_preferences to authenticated;

create or replace function public.notify(
  recipient uuid, sender uuid, ntype text, pref text, title text, message text,
  etype text, eid uuid, dedup text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  enabled boolean;
  created integer;
begin
  select case pref
           when 'taps'         then p.taps_enabled
           when 'letters'      then p.letters_enabled
           when 'replies'      then p.replies_enabled
           when 'sky'          then p.sky_enabled
           when 'diary'        then p.diary_enabled
           when 'restorations' then p.restorations_enabled
           when 'collectibles' then p.collectibles_enabled
           else true
         end
    into enabled
    from public.notification_preferences p
   where p.user_id = recipient;
  if enabled is false then
    return false;
  end if;

  insert into public.notifications
    (recipient_id, sender_id, notification_type, title, message,
     related_entity_type, related_entity_id, deduplication_key)
  values (recipient, sender, ntype, title, message, etype, eid, dedup)
  on conflict (deduplication_key) do nothing;
  get diagnostics created = row_count;
  return created > 0;
end;
$$;
revoke all on function public.notify(uuid, uuid, text, text, text, text, text, uuid, text)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- The catalog (static; nobody can write it through the API)
-- ---------------------------------------------------------------------------
create table public.collectible_catalog (
  id               text primary key check (id ~ '^[a-z_]{3,40}$'),
  name             text    not null,
  description      text    not null,
  asset_path       text    not null,
  unlock_condition text    not null,
  event_key        text    not null unique,
  -- A wearable / holdable item this keepsake makes available to dress a character in.
  grants_item      text,
  -- Can it be displayed in the shared room?
  room_item        boolean not null default false,
  sort_order       integer not null
);

insert into public.collectible_catalog (id, name, description, asset_path, unlock_condition, event_key, grants_item, room_item, sort_order) values
  ('polaroid_camera', 'Polaroid camera', 'For the little moments worth keeping.', 'svg:polaroid_camera',
     'Unlocked when the first moment is shared in A Day in My Life.', 'first_diary_entry', 'camera', true, 1),
  ('little_mailbox', 'Little mailbox', 'Somewhere for the words you leave each other.', 'svg:little_mailbox',
     'Unlocked when the first reply is sealed.', 'first_reply', null, true, 2),
  ('framed_photograph', 'Framed photograph', 'A memory, remembered twice.', 'svg:framed_photograph',
     'Unlocked when the first memory is restored together.', 'first_restoration', null, true, 3),
  ('moon_decoration', 'Moon decoration', 'The same moon, hung in a little room.', 'svg:moon_decoration',
     'Unlocked after the first stargazing moment you share.', 'first_stargazing', null, true, 4),
  ('golden_star', 'Golden star', 'A wish that came true.', 'svg:golden_star',
     'Unlocked when the first wish is marked as fulfilled.', 'first_wish_fulfilled', null, true, 5),
  ('matching_outfit', 'Matching outfits', 'Two little coordinated sets, for a day that deserves them.', 'svg:matching_outfit',
     'Unlocked when the first monthsary letter opens.', 'first_monthsary', 'matching', false, 6),
  ('golden_heart', 'Golden heart', 'For a whole year of us.', 'svg:golden_heart',
     'Unlocked on your first anniversary.', 'first_anniversary', 'heart_pin', true, 7),
  ('travel_suitcase', 'Travel suitcase', 'For the days the distance was crossed.', 'svg:travel_suitcase',
     'Unlocked when a reunion is confirmed by one of you.', 'first_reunion', 'suitcase', true, 8);

alter table public.collectible_catalog enable row level security;
revoke all on public.collectible_catalog from anon, authenticated;
grant select on public.collectible_catalog to authenticated;
create policy catalog_select on public.collectible_catalog for select to authenticated using (true);

-- Furniture that is always available in the room.
create table public.room_furniture (
  id         text primary key check (id ~ '^[a-z_]{3,30}$'),
  name       text    not null,
  sort_order integer not null
);
insert into public.room_furniture (id, name, sort_order) values
  ('window', 'Window', 1), ('sofa', 'Small sofa', 2), ('bookshelf', 'Bookshelf', 3), ('bed', 'Bed', 4),
  ('rug', 'Rug', 5), ('plant', 'Plant', 6), ('tall_plant', 'Tall plant', 7), ('lamp', 'Lamp', 8), ('fairy_lights', 'Fairy lights', 9);
alter table public.room_furniture enable row level security;
revoke all on public.room_furniture from anon, authenticated;
grant select on public.room_furniture to authenticated;
create policy furniture_select on public.room_furniture for select to authenticated using (true);

-- ---------------------------------------------------------------------------
-- Unlocked keepsakes: written ONLY by award_collectible()
-- ---------------------------------------------------------------------------
create table public.unlocked_collectibles (
  id              uuid primary key default gen_random_uuid(),
  relationship_id uuid        not null references public.relationships (id) on delete cascade,
  collectible_id  text        not null references public.collectible_catalog (id),
  source_event_id uuid,
  unlocked_at     timestamptz not null default now(),
  unique (relationship_id, collectible_id)
);
alter table public.unlocked_collectibles enable row level security;
revoke all on public.unlocked_collectibles from anon, authenticated;
grant select on public.unlocked_collectibles to authenticated;
create policy unlocked_select on public.unlocked_collectibles for select to authenticated using (public.is_member(relationship_id));

-- The single, idempotent door. Not callable by clients.
create or replace function public.award_collectible(rel uuid, ckey text, src uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.collectible_catalog; uid uuid; m record;
begin
  select * into c from public.collectible_catalog where event_key = ckey;
  if not found then raise exception 'unknown_collectible'; end if;
  insert into public.unlocked_collectibles (relationship_id, collectible_id, source_event_id)
  values (rel, c.id, src)
  on conflict (relationship_id, collectible_id) do nothing
  returning id into uid;
  if uid is null then return false; end if;   -- already unlocked: nothing more happens
  for m in select user_id from public.relationship_members where relationship_id = rel loop
    perform public.notify(m.user_id, null, 'collectible', 'collectibles', 'A little keepsake',
      c.name || ' — ' || c.unlock_condition, 'collectible', uid, 'collectible:' || rel::text || ':' || c.id || ':' || m.user_id::text);
  end loop;
  return true;
end;
$$;
revoke all on function public.award_collectible(uuid, text, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Real events → keepsakes (all AFTER triggers; each only fires on the moment
-- the event actually happens)
-- ---------------------------------------------------------------------------
create or replace function public.award_on_post() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') then
    perform public.award_collectible(new.relationship_id, 'first_diary_entry', new.id);
  end if;
  return null;
end $$;
create trigger award_on_post after insert or update of status on public.daily_posts for each row execute function public.award_on_post();

create or replace function public.award_on_reply() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.publication_status = 'published' and (tg_op = 'INSERT' or old.publication_status is distinct from 'published') then
    perform public.award_collectible(new.relationship_id, 'first_reply', new.id);
  end if;
  return null;
end $$;
create trigger award_on_reply after insert or update of publication_status on public.replies for each row execute function public.award_on_reply();

create or replace function public.award_on_restoration() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'completed' and old.status is distinct from 'completed' then
    perform public.award_collectible(new.relationship_id, 'first_restoration', new.id);
  end if;
  return null;
end $$;
create trigger award_on_restoration after update of status on public.memory_restorations for each row execute function public.award_on_restoration();

create or replace function public.award_on_sky() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.completed_at is not null and old.completed_at is null then
    perform public.award_collectible(new.relationship_id, 'first_stargazing', new.id);
  end if;
  return null;
end $$;
create trigger award_on_sky after update of completed_at on public.sky_sessions for each row execute function public.award_on_sky();

create or replace function public.award_on_wish() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.fulfilled_at is not null and old.fulfilled_at is null then
    perform public.award_collectible(new.relationship_id, 'first_wish_fulfilled', new.id);
  end if;
  return null;
end $$;
create trigger award_on_wish after update of fulfilled_at on public.wishes for each row execute function public.award_on_wish();

-- A reunion is confirmed by hand — never inferred.
create table public.reunions (
  id              uuid primary key default gen_random_uuid(),
  relationship_id uuid        not null references public.relationships (id) on delete cascade,
  met_on          date        not null,
  confirmed_by    uuid        not null references auth.users (id) on delete cascade,
  created_at      timestamptz not null default now(),
  unique (relationship_id, met_on)
);
alter table public.reunions enable row level security;
revoke all on public.reunions from anon, authenticated;
grant select on public.reunions to authenticated;
create policy reunions_select on public.reunions for select to authenticated using (public.is_member(relationship_id));

create or replace function public.confirm_reunion(day date)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid()); rel uuid; started date; today date := (now() at time zone 'Asia/Kolkata')::date; made integer;
begin
  select m.relationship_id, r.start_date into rel, started
    from public.relationship_members m join public.relationships r on r.id = m.relationship_id
   where m.user_id = me limit 1;
  if rel is null then raise exception 'not_found'; end if;
  if day is null or day > today then raise exception 'in_the_future'; end if;
  if day < started then raise exception 'before_start'; end if;
  insert into public.reunions (relationship_id, met_on, confirmed_by) values (rel, day, me)
    on conflict (relationship_id, met_on) do nothing;
  get diagnostics made = row_count;
  perform public.award_collectible(rel, 'first_reunion', (select id from public.reunions where relationship_id = rel and met_on = day));
  return made > 0;
end;
$$;
revoke all on function public.confirm_reunion(date) from public, anon;
grant execute on function public.confirm_reunion(date) to authenticated;

-- Time-based events, derived from facts already stored (an opened monthsary letter; the start date).
create or replace function public.award_due_collectibles(rel uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  letter uuid; started date;
begin
  select l.id into letter from public.monthsary_letters l
   where l.relationship_id = rel and l.publication_status = 'published' and l.unlock_at <= now()
   order by l.unlock_at limit 1;
  if letter is not null then perform public.award_collectible(rel, 'first_monthsary', letter); end if;
  select r.start_date into started from public.relationships r where r.id = rel;
  if started is not null and (started + interval '1 year')::date <= (now() at time zone 'Asia/Kolkata')::date then
    perform public.award_collectible(rel, 'first_anniversary', null);
  end if;
end;
$$;
revoke all on function public.award_due_collectibles(uuid) from public, anon, authenticated;

-- A member's visit re-checks time-based events for their own relationship only.
create or replace function public.sync_collectibles()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare rel uuid;
begin
  select m.relationship_id into rel from public.relationship_members m where m.user_id = (select auth.uid()) limit 1;
  if rel is null then raise exception 'not_found'; end if;
  perform public.award_due_collectibles(rel);
end;
$$;
revoke all on function public.sync_collectibles() from public, anon;
grant execute on function public.sync_collectibles() to authenticated;

-- The nightly job also awards time-based keepsakes (so nobody has to visit for them to appear).
create or replace function public.release_due_letters()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  made integer := 0;
begin
  for r in
    select l.id, l.author_id, p.user_id as partner_id
      from public.monthsary_letters l
      join public.relationship_members p
        on p.relationship_id = l.relationship_id and p.role = 'partner'
     where l.publication_status = 'published' and l.unlock_at <= now()
  loop
    if public.notify(r.partner_id, r.author_id, 'monthsary_letter', 'letters',
                     'A little letter is waiting',
                     'Dumbo, a new little letter is waiting for you. 💌',
                     'monthsary_letter', r.id, 'monthsary_letter:' || r.id::text) then
      made := made + 1;
    end if;
  end loop;
  for r in select id from public.relationships loop
    perform public.award_due_collectibles(r.id);
  end loop;
  return made;
end;
$$;
revoke all on function public.release_due_letters() from public, anon, authenticated;
grant execute on function public.release_due_letters() to service_role;

-- ---------------------------------------------------------------------------
-- Character profiles
-- ---------------------------------------------------------------------------
create or replace function public.all_distinct(items text[])
returns boolean language sql immutable set search_path = '' as $$
  select cardinality(items) = (select count(distinct x) from unnest(items) x);
$$;

create table public.character_profiles (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid        not null unique references auth.users (id) on delete cascade,
  relationship_id uuid        not null references public.relationships (id) on delete cascade,
  base_character  text        not null check (base_character in ('brown_bear', 'cream_bear')),
  outfit          text        not null default 'casual' check (outfit in ('casual', 'hoodie', 'pyjamas', 'sweater', 'date_night', 'matching')),
  accessories     text[]      not null default '{}',
  held_item       text        check (held_item is null or held_item in ('balloon', 'book', 'flower', 'mug', 'camera', 'suitcase')),
  expression      text        not null default 'happy' check (expression in ('happy', 'shy', 'sleepy', 'loving', 'excited')),
  background      text        not null default 'none' check (background in ('none', 'dawn', 'night', 'blossom', 'cosy')),
  updated_at      timestamptz not null default now(),
  constraint accessories_valid check (
    cardinality(accessories) <= 3
    and accessories <@ array['scarf', 'glasses', 'bow', 'flower_crown', 'beanie', 'heart_pin']::text[]
    and public.all_distinct(accessories))
);

-- The base character follows the person (Saihaj: warm brown bear, Dumbo: soft cream bear); it is not editable.
-- Wearing a keepsake item requires that the keepsake has really been unlocked — enforced here, not in the UI.
create or replace function public.character_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  role_name text; item text; need text;
begin
  if tg_op = 'INSERT' then
    select m.role into role_name from public.relationship_members m where m.user_id = new.user_id and m.relationship_id = new.relationship_id;
    if role_name is null then raise exception 'not_a_member'; end if;
    new.base_character := case role_name when 'owner' then 'brown_bear' else 'cream_bear' end;
  else
    new.base_character := old.base_character;
    new.user_id := old.user_id;
    new.relationship_id := old.relationship_id;
  end if;
  for item in select unnest(array[new.outfit, new.held_item] || new.accessories) loop
    if item is null then continue; end if;
    select c.id into need from public.collectible_catalog c where c.grants_item = item;
    if need is not null and not exists (
         select 1 from public.unlocked_collectibles u where u.relationship_id = new.relationship_id and u.collectible_id = need) then
      raise exception 'locked_item';
    end if;
  end loop;
  new.updated_at := now();
  return new;
end;
$$;
create trigger character_guard before insert or update on public.character_profiles
  for each row execute function public.character_guard();

alter table public.character_profiles enable row level security;
revoke all on public.character_profiles from anon, authenticated;
grant select on public.character_profiles to authenticated;
grant insert (user_id, relationship_id, outfit, accessories, held_item, expression, background) on public.character_profiles to authenticated;
grant update (outfit, accessories, held_item, expression, background) on public.character_profiles to authenticated;
create policy characters_select on public.character_profiles for select to authenticated using (public.is_member(relationship_id));
create policy characters_insert on public.character_profiles for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_member(relationship_id));
create policy characters_update on public.character_profiles for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- The shared room
-- ---------------------------------------------------------------------------
create table public.room_layouts (
  id              uuid primary key default gen_random_uuid(),
  relationship_id uuid        not null unique references public.relationships (id) on delete cascade,
  layout          jsonb       not null default '[]'::jsonb,
  version         integer     not null default 0,
  updated_by      uuid        references auth.users (id) on delete set null,
  updated_at      timestamptz not null default now()
);
alter table public.room_layouts enable row level security;
revoke all on public.room_layouts from anon, authenticated;
grant select on public.room_layouts to authenticated;
create policy room_select on public.room_layouts for select to authenticated using (public.is_member(relationship_id));

-- layout: [{ "item": "sofa", "x": 30, "y": 70 }, ...]  (x,y are percentages of the room)
create or replace function public.save_room_layout(expected_version integer, new_layout jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid()); rel uuid; cur public.room_layouts; e jsonb; it text; seen text[] := '{}';
begin
  select m.relationship_id into rel from public.relationship_members m where m.user_id = me limit 1;
  if rel is null then raise exception 'not_found'; end if;
  if new_layout is null or jsonb_typeof(new_layout) <> 'array' or jsonb_array_length(new_layout) > 24 then raise exception 'bad_layout'; end if;
  for e in select * from jsonb_array_elements(new_layout) loop
    if jsonb_typeof(e) <> 'object'
       or (select count(*) from jsonb_object_keys(e)) <> 3
       or not (e ? 'item' and e ? 'x' and e ? 'y')
       or jsonb_typeof(e -> 'item') <> 'string' or jsonb_typeof(e -> 'x') <> 'number' or jsonb_typeof(e -> 'y') <> 'number'
       or (e ->> 'x')::numeric not between 0 and 100 or (e ->> 'y')::numeric not between 0 and 100 then
      raise exception 'bad_layout';
    end if;
    it := e ->> 'item';
    if it = any (seen) then raise exception 'bad_layout'; end if;
    seen := seen || it;
    if not exists (select 1 from public.room_furniture f where f.id = it)
       and not exists (select 1 from public.collectible_catalog c join public.unlocked_collectibles u on u.collectible_id = c.id
                        where c.id = it and c.room_item and u.relationship_id = rel) then
      raise exception 'locked_item';
    end if;
  end loop;
  insert into public.room_layouts (relationship_id) values (rel) on conflict (relationship_id) do nothing;
  select * into cur from public.room_layouts where relationship_id = rel for update;
  if cur.version <> expected_version then raise exception 'conflict'; end if;
  update public.room_layouts set layout = new_layout, version = version + 1, updated_by = me, updated_at = now() where id = cur.id;
  return cur.version + 1;
end;
$$;
revoke all on function public.save_room_layout(integer, jsonb) from public, anon;
grant execute on function public.save_room_layout(integer, jsonb) to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.character_profiles;
    alter publication supabase_realtime add table public.unlocked_collectibles;
    alter publication supabase_realtime add table public.room_layouts;
  end if;
end $$;
