-- =============================================================================
-- Our Little World — 0008 The Memory Restoration Room
--
-- THE rule: neither person can read the other's answers until BOTH have
-- submitted. That is enforced here, by Row Level Security on
-- restoration_answers — not by hiding things in the UI:
--
--     you can read an answer if it is yours, or the restoration is 'completed'
--
-- and 'completed' can only be set by submit_perspective(), which runs inside a
-- row lock, so two people submitting at the same instant produce exactly one
-- completion and one pair of notifications.
-- =============================================================================

create table public.memory_restorations (
  id               uuid primary key default gen_random_uuid(),
  relationship_id  uuid        not null references public.relationships (id) on delete cascade,
  creator_id       uuid        not null references auth.users (id) on delete cascade,
  title            text        not null check (char_length(btrim(title)) between 1 and 120),
  memory_date      date,
  date_precision   text        not null default 'unknown' check (date_precision in ('exact', 'month', 'year', 'approximate', 'unknown')),
  approx_text      text        check (approx_text is null or char_length(approx_text) <= 80),
  location_text    text        check (location_text is null or char_length(location_text) <= 80),
  -- An existing photograph from the site (served from /photos), chosen instead of uploading one.
  static_photo_src text        check (static_photo_src is null or (static_photo_src ~ '^/photos/[A-Za-z0-9 ._()-]{1,160}$' and static_photo_src not like '%..%')),
  status           text        not null default 'draft' check (status in ('draft', 'open', 'completed')),
  shared_caption   text        not null default '' check (char_length(shared_caption) <= 1000),
  caption_version  integer     not null default 0,
  caption_updated_by uuid      references auth.users (id) on delete set null,
  show_in_timeline boolean     not null default false,
  client_token     uuid,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  completed_at     timestamptz,
  unique (creator_id, client_token),
  constraint restoration_completed_stamp check ((status = 'completed') = (completed_at is not null))
);
create index restorations_rel_idx on public.memory_restorations (relationship_id, created_at desc);

create table public.restoration_questions (
  id             uuid primary key default gen_random_uuid(),
  restoration_id uuid        not null references public.memory_restorations (id) on delete cascade,
  question_text  text        not null check (char_length(btrim(question_text)) between 1 and 300),
  display_order  integer     not null,
  is_custom      boolean     not null default false,
  unique (id, restoration_id)
);
create index restoration_questions_idx on public.restoration_questions (restoration_id, display_order);

create table public.restoration_answers (
  id             uuid primary key default gen_random_uuid(),
  restoration_id uuid        not null references public.memory_restorations (id) on delete cascade,
  question_id    uuid        not null,
  author_id      uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  answer_text    text        not null check (char_length(btrim(answer_text)) between 1 and 3000),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (question_id, author_id),
  -- An answer can only belong to a question of the SAME restoration.
  foreign key (question_id, restoration_id) references public.restoration_questions (id, restoration_id) on delete cascade
);
create index restoration_answers_idx on public.restoration_answers (restoration_id, author_id);

create table public.restoration_submissions (
  restoration_id uuid        not null references public.memory_restorations (id) on delete cascade,
  user_id        uuid        not null references auth.users (id) on delete cascade,
  submitted_at   timestamptz not null default now(),
  primary key (restoration_id, user_id)
);

create trigger restorations_updated_at before update on public.memory_restorations
  for each row execute function public.set_updated_at();
create trigger restoration_answers_updated_at before update on public.restoration_answers
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Privileges: clients can edit only descriptive fields; status, caption and
-- submissions move only through the functions below.
-- ---------------------------------------------------------------------------
revoke all on public.memory_restorations, public.restoration_questions,
              public.restoration_answers, public.restoration_submissions from anon, authenticated;
grant select, delete on public.memory_restorations to authenticated;
grant insert (relationship_id, creator_id, title, memory_date, date_precision, approx_text, location_text, static_photo_src, client_token)
  on public.memory_restorations to authenticated;
grant update (title, memory_date, date_precision, approx_text, location_text, static_photo_src) on public.memory_restorations to authenticated;
grant select, delete on public.restoration_questions to authenticated;
grant insert (restoration_id, question_text, display_order, is_custom) on public.restoration_questions to authenticated;
grant select, delete on public.restoration_answers to authenticated;
grant insert (restoration_id, question_id, author_id, answer_text) on public.restoration_answers to authenticated;
grant update (answer_text) on public.restoration_answers to authenticated;
grant select on public.restoration_submissions to authenticated;

alter table public.memory_restorations   enable row level security;
alter table public.restoration_questions enable row level security;
alter table public.restoration_answers   enable row level security;
alter table public.restoration_submissions enable row level security;

-- Restorations: a draft is the creator's alone; once opened, both people see it.
create policy restorations_select on public.memory_restorations
  for select to authenticated
  using (public.is_member(relationship_id) and (status <> 'draft' or creator_id = (select auth.uid())));
create policy restorations_insert on public.memory_restorations
  for insert to authenticated
  with check (creator_id = (select auth.uid()) and public.is_member(relationship_id));
-- Descriptive edits: the creator, and only while it is still a draft.
create policy restorations_update on public.memory_restorations
  for update to authenticated
  using (creator_id = (select auth.uid()) and status = 'draft')
  with check (creator_id = (select auth.uid()) and status = 'draft');
-- Only unfinished restorations can be deleted, and only by their creator.
create policy restorations_delete on public.memory_restorations
  for delete to authenticated
  using (creator_id = (select auth.uid()) and status <> 'completed');

-- Questions follow their restoration's visibility; the creator edits them while it's a draft.
create policy rq_select on public.restoration_questions
  for select to authenticated
  using (exists (select 1 from public.memory_restorations r where r.id = restoration_id));
create policy rq_insert on public.restoration_questions
  for insert to authenticated
  with check (exists (select 1 from public.memory_restorations r
    where r.id = restoration_id and r.creator_id = (select auth.uid()) and r.status = 'draft'));
create policy rq_delete on public.restoration_questions
  for delete to authenticated
  using (exists (select 1 from public.memory_restorations r
    where r.id = restoration_id and r.creator_id = (select auth.uid()) and r.status = 'draft'));

-- ★ THE privacy rule ★
create policy ra_select on public.restoration_answers
  for select to authenticated
  using (
    author_id = (select auth.uid())
    or exists (select 1 from public.memory_restorations r where r.id = restoration_id and r.status = 'completed')
  );
-- You write only your own answers, only while it is open, and only until you have submitted.
create policy ra_insert on public.restoration_answers
  for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and exists (select 1 from public.memory_restorations r where r.id = restoration_id and r.status = 'open')
    and not exists (select 1 from public.restoration_submissions s where s.restoration_id = restoration_answers.restoration_id and s.user_id = (select auth.uid()))
  );
create policy ra_update on public.restoration_answers
  for update to authenticated
  using (
    author_id = (select auth.uid())
    and exists (select 1 from public.memory_restorations r where r.id = restoration_id and r.status = 'open')
    and not exists (select 1 from public.restoration_submissions s where s.restoration_id = restoration_answers.restoration_id and s.user_id = (select auth.uid()))
  )
  with check (author_id = (select auth.uid()));
create policy ra_delete on public.restoration_answers
  for delete to authenticated
  using (
    author_id = (select auth.uid())
    and exists (select 1 from public.memory_restorations r where r.id = restoration_id and r.status = 'open')
    and not exists (select 1 from public.restoration_submissions s where s.restoration_id = restoration_answers.restoration_id and s.user_id = (select auth.uid()))
  );

-- Who has submitted is visible (so "Saihaj has written his side" can be shown) — never what they wrote.
create policy rs_select on public.restoration_submissions
  for select to authenticated
  using (exists (select 1 from public.memory_restorations r where r.id = restoration_id));

-- ---------------------------------------------------------------------------
-- Functions
-- ---------------------------------------------------------------------------

-- Invite the other person. Needs an original photograph and at least one question.
create or replace function public.open_restoration(rest uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid()); r public.memory_restorations; other uuid; who text;
begin
  select * into r from public.memory_restorations where id = rest for update;
  if not found or r.creator_id <> me then raise exception 'not_found'; end if;
  if r.status <> 'draft' then raise exception 'not_a_draft'; end if;
  if r.static_photo_src is null and not exists (
       select 1 from public.media_attachments m where m.restoration_id = rest and m.media_type = 'image' and m.owner_id = me) then
    raise exception 'needs_photo';
  end if;
  if not exists (select 1 from public.restoration_questions q where q.restoration_id = rest) then raise exception 'needs_question'; end if;
  select m.user_id into other from public.relationship_members m where m.relationship_id = r.relationship_id and m.user_id <> me limit 1;
  if other is null then raise exception 'no_partner'; end if;
  update public.memory_restorations set status = 'open' where id = rest;
  select p.display_name into who from public.profiles p where p.id = me;
  perform public.notify(other, me, 'restoration_invite', 'restorations', 'A memory to remember together',
    coalesce(who, 'Someone') || ' wants to remember a little moment with you. 📷', 'restoration', rest, 'restoration-invite:' || rest::text);
end;
$$;

-- Hand in your side. Completing is atomic: the row lock means two simultaneous
-- submissions yield exactly one completion and exactly one notification each.
create or replace function public.submit_perspective(rest uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid()); r public.memory_restorations; n integer; other uuid;
begin
  select * into r from public.memory_restorations where id = rest for update;
  if not found or not public.is_member(r.relationship_id) or r.status = 'draft' then raise exception 'not_found'; end if;
  if r.status = 'completed' then raise exception 'already_completed'; end if;
  if exists (select 1 from public.restoration_submissions s where s.restoration_id = rest and s.user_id = me) then
    raise exception 'already_submitted';
  end if;
  if not exists (select 1 from public.restoration_answers a where a.restoration_id = rest and a.author_id = me) then
    raise exception 'needs_an_answer';
  end if;
  insert into public.restoration_submissions (restoration_id, user_id) values (rest, me);
  select count(*) into n from public.restoration_submissions where restoration_id = rest;
  if n >= 2 then
    update public.memory_restorations set status = 'completed', completed_at = now() where id = rest;
    for other in select m.user_id from public.relationship_members m where m.relationship_id = r.relationship_id loop
      perform public.notify(other, me, 'restoration_ready', 'restorations', 'Your restored memory is ready',
        'Two hearts, one memory. Your restored memory is ready.', 'restoration', rest, 'restoration-ready:' || rest::text || ':' || other::text);
    end loop;
    return true;
  end if;
  return false;
end;
$$;

-- Shared caption with optimistic concurrency: you must say which version you read.
create or replace function public.update_shared_caption(rest uuid, expected_version integer, new_caption text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid()); r public.memory_restorations;
begin
  select * into r from public.memory_restorations where id = rest for update;
  if not found or not public.is_member(r.relationship_id) then raise exception 'not_found'; end if;
  if r.status <> 'completed' then raise exception 'not_completed'; end if;
  if r.caption_version <> expected_version then raise exception 'conflict'; end if;
  if char_length(new_caption) > 1000 then raise exception 'too_long'; end if;
  update public.memory_restorations
     set shared_caption = new_caption, caption_version = caption_version + 1, caption_updated_by = me
   where id = rest;
  return r.caption_version + 1;
end;
$$;

-- Either person can show a completed memory in the relationship timeline (or hide it again).
create or replace function public.set_restoration_timeline(rest uuid, on_timeline boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.memory_restorations set show_in_timeline = on_timeline
   where id = rest and status = 'completed' and public.is_member(relationship_id);
  if not found then raise exception 'not_found'; end if;
end;
$$;

revoke all on function public.open_restoration(uuid), public.submit_perspective(uuid),
  public.update_shared_caption(uuid, integer, text), public.set_restoration_timeline(uuid, boolean) from public, anon;
grant execute on function public.open_restoration(uuid), public.submit_perspective(uuid),
  public.update_shared_caption(uuid, integer, text), public.set_restoration_timeline(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Media, replies and favourites can now point at a restoration (real foreign keys)
-- ---------------------------------------------------------------------------
alter table public.media_attachments add column restoration_id uuid references public.memory_restorations (id) on delete cascade;
create index media_restoration_idx on public.media_attachments (restoration_id);
alter table public.media_attachments drop constraint media_one_parent;
alter table public.media_attachments add constraint media_one_parent check (
  (reply_id is not null)::int + (letter_id is not null)::int + (post_id is not null)::int
  + (wish_id is not null)::int + (restoration_id is not null)::int = 1);
grant insert (restoration_id) on public.media_attachments to authenticated;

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
      or (restoration_id is not null and exists (select 1 from public.memory_restorations m where m.id = restoration_id))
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
        where r.id = reply_id and r.author_id = (select auth.uid()) and r.relationship_id = media_attachments.relationship_id))
      or (letter_id is not null and public.is_owner(relationship_id) and exists (
        select 1 from public.monthsary_letters l
        where l.id = letter_id and l.relationship_id = media_attachments.relationship_id))
      or (post_id is not null and exists (
        select 1 from public.daily_posts p
        where p.id = post_id and p.author_id = (select auth.uid()) and p.relationship_id = media_attachments.relationship_id))
      or (wish_id is not null and exists (
        select 1 from public.wishes w
        where w.id = wish_id and w.author_id = (select auth.uid()) and w.relationship_id = media_attachments.relationship_id))
      -- The original photograph: its creator, any time before it's completed.
      -- Extra photographs and voice notes: either person, but only after it's completed
      -- (so nothing about one person's side can be attached early).
      or (restoration_id is not null and exists (
        select 1 from public.memory_restorations m
        where m.id = restoration_id and m.relationship_id = media_attachments.relationship_id
          and ((m.creator_id = (select auth.uid()) and m.status <> 'completed') or m.status = 'completed')))
    )
  );

alter table public.replies add column restoration_id uuid references public.memory_restorations (id) on delete cascade;
create index replies_restoration_idx on public.replies (restoration_id);
alter table public.replies drop constraint replies_one_parent;
alter table public.replies add constraint replies_one_parent check (
  (monthsary_letter_id is not null)::int + (static_key is not null)::int + (post_id is not null)::int + (restoration_id is not null)::int = 1);
grant insert (restoration_id) on public.replies to authenticated;
drop policy replies_select on public.replies;
create policy replies_select on public.replies
  for select to authenticated
  using (
    public.is_member(relationship_id)
    and (publication_status = 'published' or author_id = (select auth.uid()))
    and (post_id is null or exists (select 1 from public.daily_posts p where p.id = post_id))
    and (restoration_id is null or exists (select 1 from public.memory_restorations m where m.id = restoration_id))
  );
drop policy replies_insert on public.replies;
create policy replies_insert on public.replies
  for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and public.is_member(relationship_id)
    and (
      (monthsary_letter_id is null and post_id is null and restoration_id is null)
      or (monthsary_letter_id is not null and exists (
            select 1 from public.monthsary_letters l where l.id = monthsary_letter_id and l.relationship_id = replies.relationship_id))
      or (post_id is not null and exists (
            select 1 from public.daily_posts p where p.id = post_id and p.relationship_id = replies.relationship_id and p.status = 'published'))
      or (restoration_id is not null and exists (
            select 1 from public.memory_restorations m where m.id = restoration_id and m.relationship_id = replies.relationship_id and m.status = 'completed'))
    )
  );

alter table public.favourites add column restoration_id uuid references public.memory_restorations (id) on delete cascade;
alter table public.favourites drop constraint favourites_one_target;
alter table public.favourites add constraint favourites_one_target check (
  (reply_id is not null)::int + (post_id is not null)::int + (restoration_id is not null)::int = 1);
create unique index favourites_user_restoration_uniq on public.favourites (user_id, restoration_id);
grant insert (restoration_id) on public.favourites to authenticated;
drop policy favourites_insert on public.favourites;
create policy favourites_insert on public.favourites
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and public.is_member(relationship_id)
    and (
      (reply_id is not null and exists (select 1 from public.replies r where r.id = reply_id and r.relationship_id = favourites.relationship_id))
      or (post_id is not null and exists (select 1 from public.daily_posts p where p.id = post_id and p.relationship_id = favourites.relationship_id))
      or (restoration_id is not null and exists (select 1 from public.memory_restorations m where m.id = restoration_id and m.relationship_id = favourites.relationship_id))
    )
  );

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.memory_restorations;
    alter publication supabase_realtime add table public.restoration_submissions;
  end if;
end $$;
