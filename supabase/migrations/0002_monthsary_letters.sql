-- =============================================================================
-- Our Little World — 0002 monthsary letters
--
-- A letter can only be READ by the partner when ALL of these hold, enforced by
-- the database itself (not the app, not the browser):
--   1. it has been published by the owner, and
--   2. its unlock time has passed according to the DATABASE clock.
-- A locked letter's contents are never sent to the browser at all.
-- =============================================================================

create table public.monthsary_letters (
  id                 uuid primary key default gen_random_uuid(),
  relationship_id    uuid        not null references public.relationships (id) on delete cascade,
  author_id          uuid        not null references auth.users (id),
  milestone_number   integer     not null check (milestone_number >= 1),
  title              text        not null default '' check (char_length(title) <= 200),
  content            text        not null default '' check (char_length(content) <= 20000),
  unlock_at          timestamptz not null,
  publication_status text        not null default 'draft'
                                 check (publication_status in ('draft', 'published')),
  is_anniversary     boolean     generated always as (milestone_number % 12 = 0) stored,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  published_at       timestamptz,
  unique (relationship_id, milestone_number),
  -- An empty letter can never be published.
  constraint published_letters_have_content
    check (publication_status <> 'published' or char_length(btrim(content)) > 0)
);

create index monthsary_letters_rel_idx on public.monthsary_letters (relationship_id, milestone_number);

create or replace function public.monthsary_letters_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  if new.publication_status = 'published'
     and (tg_op = 'INSERT' or old.publication_status <> 'published') then
    new.published_at = now();
  elsif new.publication_status = 'draft' then
    new.published_at = null;
  end if;
  return new;
end;
$$;
create trigger monthsary_letters_before_write
  before insert or update on public.monthsary_letters
  for each row execute function public.monthsary_letters_before_write();

-- ---------------------------------------------------------------------------
-- Which letters has each person opened? (drives opened/unopened envelopes)
-- ---------------------------------------------------------------------------
create table public.letter_reads (
  letter_id uuid        not null references public.monthsary_letters (id) on delete cascade,
  user_id   uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  opened_at timestamptz not null default now(),
  primary key (letter_id, user_id)
);

revoke all on public.monthsary_letters, public.letter_reads from anon, authenticated;
grant select, insert, delete on public.monthsary_letters to authenticated;
grant update (title, content, unlock_at, publication_status, milestone_number)
  on public.monthsary_letters to authenticated;
grant select, insert on public.letter_reads to authenticated;

alter table public.monthsary_letters enable row level security;
alter table public.letter_reads      enable row level security;

-- READ: the owner sees everything (drafts, scheduled); the partner sees only
-- published letters whose unlock time has passed on the database clock.
create policy letters_select on public.monthsary_letters
  for select to authenticated
  using (
    public.is_owner(relationship_id)
    or (
      public.is_member(relationship_id)
      and publication_status = 'published'
      and unlock_at <= now()
    )
  );

-- WRITE: owner only, and a letter must be authored by the person writing it.
create policy letters_insert on public.monthsary_letters
  for insert to authenticated
  with check (public.is_owner(relationship_id) and author_id = (select auth.uid()));
create policy letters_update on public.monthsary_letters
  for update to authenticated
  using (public.is_owner(relationship_id))
  with check (public.is_owner(relationship_id) and author_id = (select auth.uid()));
create policy letters_delete on public.monthsary_letters
  for delete to authenticated
  using (public.is_owner(relationship_id));

-- Reads: you can record your own "opened", and only for a letter you can see.
create policy letter_reads_select on public.letter_reads
  for select to authenticated using (user_id = (select auth.uid()));
create policy letter_reads_insert on public.letter_reads
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.monthsary_letters l where l.id = letter_id)
  );

-- ---------------------------------------------------------------------------
-- Countdown helper: reveals ONLY the next unlock moment, never any content.
-- ---------------------------------------------------------------------------
create or replace function public.next_letter_unlock(rel uuid)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select case when public.is_member(rel) then (
    select min(l.unlock_at)
    from public.monthsary_letters l
    where l.relationship_id = rel
      and l.publication_status = 'published'
      and l.unlock_at > now()
  ) end;
$$;
revoke all on function public.next_letter_unlock(uuid) from public, anon;
grant execute on function public.next_letter_unlock(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Release job: notify the partner once for every letter that has unlocked.
-- Idempotent (deduplication_key), and the letters are readable regardless of
-- whether this ever runs — a failed notification never blocks a letter.
-- Called by a scheduler with the service role (see README); never by clients.
-- ---------------------------------------------------------------------------
create or replace function public.release_due_letters()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  inserted integer;
begin
  insert into public.notifications
    (recipient_id, sender_id, notification_type, title, message,
     related_entity_id, related_entity_type, deduplication_key)
  select p.user_id, l.author_id, 'monthsary_letter',
         'A little letter is waiting',
         'Dumbo, a new little letter is waiting for you. 💌',
         l.id, 'monthsary_letter', 'monthsary_letter:' || l.id::text
  from public.monthsary_letters l
  join public.relationship_members p
    on p.relationship_id = l.relationship_id and p.role = 'partner'
  where l.publication_status = 'published' and l.unlock_at <= now()
  on conflict (deduplication_key) do nothing;

  get diagnostics inserted = row_count;
  return inserted;
end;
$$;
revoke all on function public.release_due_letters() from public, anon, authenticated;
grant execute on function public.release_due_letters() to service_role;
