-- =============================================================================
-- Our Little World — 0006 A Day in My Life (shared diary)
--
-- • daily_posts      one person's moment: words, mood, place; photos / voice
--                    notes / video attach through media_attachments.
--                    A post is a DRAFT (only its author can see it) until it is
--                    published — so a half-uploaded post is never shown, and a
--                    failed upload can simply be retried.
-- • post_reactions   one reaction per person per post (changing it replaces it).
-- • kept_memories    "keep this as a memory": a link to the post, so the photos
--                    and voice notes are REUSED, never copied.
-- • replies, media_attachments and favourites gain a real post_id foreign key.
-- =============================================================================

create table public.daily_posts (
  id              uuid primary key default gen_random_uuid(),
  relationship_id uuid        not null references public.relationships (id) on delete cascade,
  author_id       uuid        not null references auth.users (id) on delete cascade,
  content         text        not null default '' check (char_length(content) <= 5000),
  mood            text        check (mood in ('happy', 'calm', 'tired', 'excited', 'missing_you', 'grateful', 'sleepy', 'busy')),
  location_text   text        check (location_text is null or char_length(location_text) <= 80),
  status          text        not null default 'draft' check (status in ('draft', 'published')),
  client_token    uuid,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  published_at    timestamptz,
  -- The calendar day a post belongs to, in India Standard Time (same clock as the monthsary letters).
  posted_on       date generated always as ((coalesce(published_at, created_at) at time zone 'Asia/Kolkata')::date) stored,
  unique (author_id, client_token)
);
create index daily_posts_rel_idx on public.daily_posts (relationship_id, posted_on desc, published_at desc);

create or replace function public.daily_posts_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  if tg_op = 'UPDATE' and old.status = 'published' and new.status = 'draft' then
    raise exception 'a published moment cannot go back to being a draft';
  end if;
  if new.status = 'published' and (tg_op = 'INSERT' or old.status <> 'published') then
    -- Needs something to share: words, or at least one attached file.
    if btrim(new.content) = '' and not exists (
         select 1 from public.media_attachments m where m.post_id = new.id) then
      raise exception 'a moment needs some words or a photo, voice note or video';
    end if;
    new.published_at = now();
  end if;
  return new;
end;
$$;
create trigger daily_posts_before_write before insert or update on public.daily_posts
  for each row execute function public.daily_posts_before_write();

-- Tell the other person exactly once, when a moment is first published.
create or replace function public.daily_posts_after_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare other uuid; who text;
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status <> 'published') then
    select m.user_id into other from public.relationship_members m
     where m.relationship_id = new.relationship_id and m.user_id <> new.author_id limit 1;
    select p.display_name into who from public.profiles p where p.id = new.author_id;
    if other is not null then
      perform public.notify(other, new.author_id, 'diary_post', 'diary',
        'A little moment from their day',
        coalesce(who, 'Someone') || ' shared a little moment from their day. 📸',
        'daily_post', new.id, 'post:' || new.id::text);
    end if;
  end if;
  return new;
end;
$$;
create trigger daily_posts_after_write after insert or update on public.daily_posts
  for each row execute function public.daily_posts_after_write();

revoke all on public.daily_posts from anon, authenticated;
grant select, delete on public.daily_posts to authenticated;
grant insert (relationship_id, author_id, content, mood, location_text, status, client_token)
  on public.daily_posts to authenticated;
grant update (content, mood, location_text, status) on public.daily_posts to authenticated;
alter table public.daily_posts enable row level security;

create policy daily_posts_select on public.daily_posts
  for select to authenticated
  using (public.is_member(relationship_id) and (status = 'published' or author_id = (select auth.uid())));
create policy daily_posts_insert on public.daily_posts
  for insert to authenticated
  with check (author_id = (select auth.uid()) and public.is_member(relationship_id));
create policy daily_posts_update on public.daily_posts
  for update to authenticated
  using (author_id = (select auth.uid()))
  with check (author_id = (select auth.uid()) and public.is_member(relationship_id));
create policy daily_posts_delete on public.daily_posts
  for delete to authenticated using (author_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Reactions: one per person per post. Avoids public-style engagement counts.
-- ---------------------------------------------------------------------------
create table public.post_reactions (
  id            uuid primary key default gen_random_uuid(),
  post_id       uuid        not null references public.daily_posts (id) on delete cascade,
  user_id       uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  reaction_type text        not null check (reaction_type in ('love', 'missing', 'funny', 'hug', 'little_love')),
  created_at    timestamptz not null default now(),
  unique (post_id, user_id)
);
revoke all on public.post_reactions from anon, authenticated;
grant select, delete on public.post_reactions to authenticated;
grant insert (post_id, user_id, reaction_type) on public.post_reactions to authenticated;
grant update (reaction_type) on public.post_reactions to authenticated;
alter table public.post_reactions enable row level security;

-- A reaction is visible exactly when its post is.
create policy post_reactions_select on public.post_reactions
  for select to authenticated
  using (exists (select 1 from public.daily_posts p where p.id = post_id));
create policy post_reactions_insert on public.post_reactions
  for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.daily_posts p where p.id = post_id));
create policy post_reactions_update on public.post_reactions
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy post_reactions_delete on public.post_reactions
  for delete to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Kept memories: either person can keep a moment forever. It is a link to the
-- post, so its media is reused, not duplicated.
-- ---------------------------------------------------------------------------
create table public.kept_memories (
  id              uuid primary key default gen_random_uuid(),
  relationship_id uuid        not null references public.relationships (id) on delete cascade,
  post_id         uuid        not null unique references public.daily_posts (id) on delete cascade,
  kept_by         uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  title           text        check (title is null or char_length(title) <= 120),
  created_at      timestamptz not null default now()
);
revoke all on public.kept_memories from anon, authenticated;
grant select, delete on public.kept_memories to authenticated;
grant insert (relationship_id, post_id, kept_by, title) on public.kept_memories to authenticated;
grant update (title) on public.kept_memories to authenticated;
alter table public.kept_memories enable row level security;

create policy kept_memories_select on public.kept_memories
  for select to authenticated
  using (public.is_member(relationship_id) and exists (select 1 from public.daily_posts p where p.id = post_id));
create policy kept_memories_insert on public.kept_memories
  for insert to authenticated
  with check (
    kept_by = (select auth.uid()) and public.is_member(relationship_id)
    and exists (select 1 from public.daily_posts p
                where p.id = post_id and p.relationship_id = kept_memories.relationship_id and p.status = 'published')
  );
create policy kept_memories_update on public.kept_memories
  for update to authenticated using (kept_by = (select auth.uid())) with check (kept_by = (select auth.uid()));
create policy kept_memories_delete on public.kept_memories
  for delete to authenticated using (kept_by = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Replies to posts (real foreign key). A reply to a post needs a post you can see.
-- ---------------------------------------------------------------------------
alter table public.replies add column post_id uuid references public.daily_posts (id) on delete cascade;
create index replies_post_idx on public.replies (post_id);
alter table public.replies drop constraint replies_one_parent;
alter table public.replies add constraint replies_one_parent check (
  (monthsary_letter_id is not null)::int + (static_key is not null)::int + (post_id is not null)::int = 1);
grant insert (post_id) on public.replies to authenticated;

drop policy replies_select on public.replies;
create policy replies_select on public.replies
  for select to authenticated
  using (
    public.is_member(relationship_id)
    and (publication_status = 'published' or author_id = (select auth.uid()))
    and (post_id is null or exists (select 1 from public.daily_posts p where p.id = post_id))
  );
drop policy replies_insert on public.replies;
create policy replies_insert on public.replies
  for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and public.is_member(relationship_id)
    and (
      (monthsary_letter_id is null and post_id is null)
      or (monthsary_letter_id is not null and exists (
            select 1 from public.monthsary_letters l
            where l.id = monthsary_letter_id and l.relationship_id = replies.relationship_id))
      or (post_id is not null and exists (
            select 1 from public.daily_posts p
            where p.id = post_id and p.relationship_id = replies.relationship_id and p.status = 'published'))
    )
  );

-- ---------------------------------------------------------------------------
-- Media on posts. Visible exactly when the post is; only the author attaches.
-- ---------------------------------------------------------------------------
alter table public.media_attachments
  add column post_id uuid references public.daily_posts (id) on delete cascade;
create index media_post_idx on public.media_attachments (post_id);
alter table public.media_attachments drop constraint media_one_parent;
alter table public.media_attachments add constraint media_one_parent
  check ((reply_id is not null)::int + (letter_id is not null)::int + (post_id is not null)::int = 1);
grant insert (post_id) on public.media_attachments to authenticated;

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
      or
      (letter_id is not null and public.is_owner(relationship_id) and exists (
        select 1 from public.monthsary_letters l
        where l.id = letter_id and l.relationship_id = media_attachments.relationship_id))
      or
      (post_id is not null and exists (
        select 1 from public.daily_posts p
        where p.id = post_id and p.author_id = (select auth.uid())
          and p.relationship_id = media_attachments.relationship_id))
    )
  );

-- ---------------------------------------------------------------------------
-- Favourites (private) can now point at a post.
-- ---------------------------------------------------------------------------
alter table public.favourites add column post_id uuid references public.daily_posts (id) on delete cascade;
alter table public.favourites drop constraint favourites_one_target;
alter table public.favourites add constraint favourites_one_target
  check ((reply_id is not null)::int + (post_id is not null)::int = 1);
create unique index favourites_user_post_uniq on public.favourites (user_id, post_id);
grant insert (post_id) on public.favourites to authenticated;
drop policy favourites_insert on public.favourites;
create policy favourites_insert on public.favourites
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and public.is_member(relationship_id)
    and (
      (reply_id is not null and exists (select 1 from public.replies r
                 where r.id = reply_id and r.relationship_id = favourites.relationship_id))
      or (post_id is not null and exists (select 1 from public.daily_posts p
                 where p.id = post_id and p.relationship_id = favourites.relationship_id))
    )
  );

-- Realtime: new moments and reactions show up without refreshing.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.daily_posts;
    alter publication supabase_realtime add table public.post_reactions;
  end if;
end $$;
