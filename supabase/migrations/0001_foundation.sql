-- =============================================================================
-- Our Little World — 0001 foundation
--
-- Two accounts (owner = Saihaj, partner = Dumbo) sharing one relationship.
-- Everything is private: Row Level Security is ON for every table and nothing
-- is readable by `anon`. The browser never gets a privileged key.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Relationship + membership
-- ---------------------------------------------------------------------------
create table public.relationships (
  id                uuid primary key default gen_random_uuid(),
  start_date        date        not null,  -- the day you became a couple; supplied at setup, never guessed
  default_timezone  text        not null default 'Asia/Kolkata',
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create table public.relationship_members (
  relationship_id uuid        not null references public.relationships (id) on delete cascade,
  user_id         uuid        not null references auth.users (id)          on delete cascade,
  role            text        not null check (role in ('owner', 'partner')),
  created_at      timestamptz not null default now(),
  primary key (relationship_id, user_id),
  -- A person belongs to exactly one relationship, and a relationship has
  -- exactly one owner and one partner: two people, never more.
  unique (user_id),
  unique (relationship_id, role)
);

create table public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  display_name  text        not null check (char_length(display_name) between 1 and 60),
  role          text        not null check (role in ('owner', 'partner')),
  avatar_path   text,
  timezone      text        not null default 'Asia/Kolkata',
  city_name     text        check (char_length(city_name) <= 120),
  latitude      double precision check (latitude  between -90  and 90),
  longitude     double precision check (longitude between -180 and 180),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create trigger relationships_updated_at before update on public.relationships
  for each row execute function public.set_updated_at();
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Membership checks (SECURITY DEFINER so policies can use them without
-- recursing into the very tables they protect).
-- ---------------------------------------------------------------------------
create or replace function public.is_member(rel uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.relationship_members m
    where m.relationship_id = rel and m.user_id = (select auth.uid())
  );
$$;

create or replace function public.is_owner(rel uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.relationship_members m
    where m.relationship_id = rel and m.user_id = (select auth.uid()) and m.role = 'owner'
  );
$$;

create or replace function public.shares_relationship_with(other uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.relationship_members a
    join public.relationship_members b on b.relationship_id = a.relationship_id
    where a.user_id = (select auth.uid()) and b.user_id = other
  );
$$;

revoke all on function public.is_member(uuid)               from public, anon;
revoke all on function public.is_owner(uuid)                from public, anon;
revoke all on function public.shares_relationship_with(uuid) from public, anon;
grant execute on function public.is_member(uuid)               to authenticated;
grant execute on function public.is_owner(uuid)                to authenticated;
grant execute on function public.shares_relationship_with(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Notifications (in-app notification centre)
-- ---------------------------------------------------------------------------
create table public.notifications (
  id                  uuid primary key default gen_random_uuid(),
  recipient_id        uuid        not null references auth.users (id) on delete cascade,
  sender_id           uuid        references auth.users (id) on delete set null,
  notification_type   text        not null,
  title               text        not null,
  message             text        not null,
  related_entity_id   uuid,
  related_entity_type text,
  read_at             timestamptz,
  created_at          timestamptz not null default now(),
  -- Idempotency: the same event can never notify twice.
  deduplication_key   text        unique
);
create index notifications_recipient_idx
  on public.notifications (recipient_id, created_at desc);

create table public.notification_preferences (
  user_id            uuid primary key references auth.users (id) on delete cascade,
  taps_enabled       boolean not null default true,
  letters_enabled    boolean not null default true,
  replies_enabled    boolean not null default true,
  sky_enabled        boolean not null default true,
  diary_enabled      boolean not null default true,
  restorations_enabled boolean not null default true,
  push_enabled       boolean not null default false,
  updated_at         timestamptz not null default now()
);
create trigger notification_preferences_updated_at before update on public.notification_preferences
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Privileges: start from nothing, grant only what the app needs.
-- ---------------------------------------------------------------------------
revoke all on public.relationships, public.relationship_members, public.profiles,
              public.notifications, public.notification_preferences
  from anon, authenticated;

grant select                    on public.relationships           to authenticated;
grant update (start_date)       on public.relationships           to authenticated;
grant select                    on public.relationship_members    to authenticated;
grant select, insert            on public.profiles                to authenticated;
grant update (display_name, avatar_path, timezone, city_name, latitude, longitude)
                                on public.profiles                to authenticated;
grant select                    on public.notifications           to authenticated;
grant update (read_at)          on public.notifications           to authenticated;
grant select, insert, update    on public.notification_preferences to authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.relationships            enable row level security;
alter table public.relationship_members     enable row level security;
alter table public.profiles                 enable row level security;
alter table public.notifications            enable row level security;
alter table public.notification_preferences enable row level security;

create policy relationships_select on public.relationships
  for select to authenticated using (public.is_member(id));
create policy relationships_update on public.relationships
  for update to authenticated using (public.is_owner(id)) with check (public.is_owner(id));

create policy members_select on public.relationship_members
  for select to authenticated using (public.is_member(relationship_id));

create policy profiles_select on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or public.shares_relationship_with(id));
create policy profiles_insert on public.profiles
  for insert to authenticated with check (id = (select auth.uid()));
create policy profiles_update on public.profiles
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy notifications_select on public.notifications
  for select to authenticated using (recipient_id = (select auth.uid()));
-- Only read_at is updatable (column privilege above); only by the recipient.
create policy notifications_mark_read on public.notifications
  for update to authenticated
  using (recipient_id = (select auth.uid())) with check (recipient_id = (select auth.uid()));

create policy notification_prefs_select on public.notification_preferences
  for select to authenticated using (user_id = (select auth.uid()));
create policy notification_prefs_insert on public.notification_preferences
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy notification_prefs_update on public.notification_preferences
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- One-time setup: link the two existing accounts into a relationship.
-- Run it ONCE from the Supabase SQL editor (see README). It cannot be called
-- from the browser: execute is revoked from every client role.
-- ---------------------------------------------------------------------------
create or replace function public.bootstrap_relationship(
  owner_email   text,
  partner_email text,
  start_on      date,   -- required: the day you became a couple (monthsaries count from it)
  owner_name    text default 'Saihaj',
  partner_name  text default 'Dumbo'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner_id   uuid;
  partner_id uuid;
  rel_id     uuid;
begin
  select id into owner_id   from auth.users where lower(email) = lower(owner_email);
  select id into partner_id from auth.users where lower(email) = lower(partner_email);
  if owner_id is null or partner_id is null then
    raise exception 'Both accounts must exist first (create them in Authentication → Users).';
  end if;
  if owner_id = partner_id then
    raise exception 'The two accounts must be different people.';
  end if;

  select relationship_id into rel_id from public.relationship_members where user_id = owner_id;
  if rel_id is null then
    insert into public.relationships (start_date) values (start_on) returning id into rel_id;
    insert into public.relationship_members (relationship_id, user_id, role)
      values (rel_id, owner_id, 'owner'), (rel_id, partner_id, 'partner');
  end if;

  insert into public.profiles (id, display_name, role)
    values (owner_id, owner_name, 'owner'), (partner_id, partner_name, 'partner')
    on conflict (id) do nothing;
  insert into public.notification_preferences (user_id)
    values (owner_id), (partner_id)
    on conflict (user_id) do nothing;

  return rel_id;
end;
$$;
revoke all on function public.bootstrap_relationship(text, text, date, text, text)
  from public, anon, authenticated;
