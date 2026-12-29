-- =============================================================================
-- Our Little World — 0003 replies, private media, favourites, notify()
--
--  * notify()        one place that creates notifications: idempotent and
--                    honours each person's notification preferences.
--  * replies         "A Little Something From You" — handwritten replies to
--                    letters, memories, stories (and later diary / restorations).
--  * media_attachments + private `media` storage bucket
--  * favourites      a small reusable "keep this one" mechanism
-- =============================================================================

-- ---------------------------------------------------------------------------
-- notify(): the single door into the notifications table.
--   * `pref` is the preference category: taps | letters | replies | sky |
--     diary | restorations. A person who switched a category off gets no
--     notification of that kind at all (in-app or push).
--   * The same `dedup` key can never notify twice.
--   * Returns true only if a new notification was actually created.
-- Never callable by clients; triggers (security definer) and the service role use it.
-- ---------------------------------------------------------------------------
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
           else true
         end
    into enabled
    from public.notification_preferences p
   where p.user_id = recipient;
  -- No preferences row yet means "everything on".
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

-- The monthsary release job now goes through notify() (so it honours the
-- "letters" preference too).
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
  return made;
end;
$$;
revoke all on function public.release_due_letters() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Replies
-- A reply belongs to exactly ONE parent:
--   * a monthsary letter (real foreign key), or
--   * a piece of the website's own written content, identified by
--     (static_kind, static_key). That content lives in code, not in the
--     database, so the key can't be a foreign key; the server validates it
--     against the real content list, and the database restricts its shape.
-- Later migrations add diary posts and restorations as further real parents.
-- ---------------------------------------------------------------------------
create table public.replies (
  id                  uuid primary key default gen_random_uuid(),
  relationship_id     uuid        not null references public.relationships (id) on delete cascade,
  author_id           uuid        not null references auth.users (id) on delete cascade,
  monthsary_letter_id uuid        references public.monthsary_letters (id) on delete cascade,
  static_kind         text        check (static_kind in ('letter', 'memory', 'story')),
  static_key          text        check (static_key ~ '^[a-z0-9-]{1,80}$'),
  content             text        not null default '' check (char_length(content) <= 10000),
  publication_status  text        not null default 'draft' check (publication_status in ('draft', 'published')),
  -- Lets the browser retry a submit safely: the same token can only ever create one reply.
  client_token        uuid,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  published_at        timestamptz,
  constraint replies_one_parent check (
    (monthsary_letter_id is not null)::int + (static_key is not null)::int = 1
  ),
  constraint replies_static_pair check ((static_key is null) = (static_kind is null)),
  constraint replies_published_have_words check (
    publication_status = 'draft' or char_length(btrim(content)) > 0
  ),
  unique (author_id, client_token)
);
create index replies_rel_idx    on public.replies (relationship_id, published_at desc);
create index replies_letter_idx on public.replies (monthsary_letter_id);
create index replies_static_idx on public.replies (static_kind, static_key);

create or replace function public.replies_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.publication_status = 'published' and new.publication_status = 'draft' then
    raise exception 'A sealed reply cannot go back to being a draft';
  end if;
  new.updated_at = now();
  if new.publication_status = 'published' and (tg_op = 'INSERT' or old.publication_status <> 'published') then
    new.published_at = now();
  end if;
  return new;
end;
$$;
create trigger replies_before_write before insert or update on public.replies
  for each row execute function public.replies_before_write();

-- Notify the other person exactly once, when a reply is first sealed.
create or replace function public.replies_after_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  other uuid;
  who   text;
begin
  if new.publication_status = 'published'
     and (tg_op = 'INSERT' or old.publication_status <> 'published') then
    select m.user_id into other
      from public.relationship_members m
     where m.relationship_id = new.relationship_id and m.user_id <> new.author_id
     limit 1;
    select p.display_name into who from public.profiles p where p.id = new.author_id;
    if other is not null then
      perform public.notify(other, new.author_id, 'reply', 'replies',
        'A little something for you',
        coalesce(who, 'Someone') || ' left you a little something. 💌',
        'reply', new.id, 'reply:' || new.id::text);
    end if;
  end if;
  return new;
end;
$$;
create trigger replies_after_write after insert or update on public.replies
  for each row execute function public.replies_after_write();

revoke all on public.replies from anon, authenticated;
grant select, delete on public.replies to authenticated;
grant insert (relationship_id, author_id, monthsary_letter_id, static_kind, static_key,
              content, publication_status, client_token)
  on public.replies to authenticated;
grant update (content, publication_status) on public.replies to authenticated;

alter table public.replies enable row level security;

-- You read sealed replies from either of you, plus your OWN drafts. Never the other person's drafts.
create policy replies_select on public.replies
  for select to authenticated
  using (
    public.is_member(relationship_id)
    and (publication_status = 'published' or author_id = (select auth.uid()))
  );
-- You write as yourself, and a reply to a monthsary letter needs that letter
-- to be one you can actually see (so Dumbo can't reply to a locked letter).
create policy replies_insert on public.replies
  for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and public.is_member(relationship_id)
    and (
      monthsary_letter_id is null
      or exists (
        select 1 from public.monthsary_letters l
        where l.id = monthsary_letter_id and l.relationship_id = replies.relationship_id
      )
    )
  );
create policy replies_update on public.replies
  for update to authenticated
  using (author_id = (select auth.uid()))
  with check (author_id = (select auth.uid()) and public.is_member(relationship_id));
create policy replies_delete on public.replies
  for delete to authenticated
  using (author_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Media attachments (photos, voice notes, videos)
-- A file's visibility follows its parent: attached to a draft → only its
-- author can see it; attached to a sealed reply → both of you can.
-- ---------------------------------------------------------------------------
create table public.media_attachments (
  id               uuid primary key default gen_random_uuid(),
  relationship_id  uuid        not null references public.relationships (id) on delete cascade,
  owner_id         uuid        not null references auth.users (id) on delete cascade,
  storage_path     text        not null unique,
  media_type       text        not null check (media_type in ('image', 'video', 'audio')),
  mime_type        text        not null,
  file_size        bigint      not null check (file_size > 0 and file_size <= 52428800),
  duration_seconds numeric     check (duration_seconds is null or (duration_seconds >= 0 and duration_seconds <= 3600)),
  reply_id         uuid        references public.replies (id) on delete cascade,
  created_at       timestamptz not null default now(),
  -- Files live under <relationship id>/<owner id>/<file>; nothing else is accepted.
  constraint media_path_shape check (storage_path like relationship_id::text || '/' || owner_id::text || '/%'),
  constraint media_mime_matches_type check (mime_type like media_type || '/%'),
  constraint media_one_parent check ((reply_id is not null)::int = 1)
);
create index media_reply_idx on public.media_attachments (reply_id);

revoke all on public.media_attachments from anon, authenticated;
grant select, delete on public.media_attachments to authenticated;
grant insert (relationship_id, owner_id, storage_path, media_type, mime_type, file_size,
              duration_seconds, reply_id)
  on public.media_attachments to authenticated;
alter table public.media_attachments enable row level security;

create policy media_select on public.media_attachments
  for select to authenticated
  using (
    public.is_member(relationship_id)
    and (
      owner_id = (select auth.uid())
      or (reply_id is not null and exists (select 1 from public.replies r where r.id = reply_id))
    )
  );
create policy media_insert on public.media_attachments
  for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and public.is_member(relationship_id)
    and (
      reply_id is null
      or exists (
        select 1 from public.replies r
        where r.id = reply_id and r.author_id = (select auth.uid())
          and r.relationship_id = media_attachments.relationship_id
      )
    )
  );
create policy media_delete on public.media_attachments
  for delete to authenticated
  using (owner_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Private storage bucket. Not public: files are only ever served through
-- short-lived signed URLs, and only to people allowed to see the parent.
-- 50 MB is the Supabase free-plan ceiling for one file.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', false, 52428800, array[
  'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic',
  'audio/webm', 'audio/mp4', 'audio/mpeg', 'audio/ogg', 'audio/wav', 'audio/x-m4a', 'audio/aac',
  'video/mp4', 'video/webm', 'video/quicktime'
])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Upload only into your own folder inside your own relationship's folder.
create policy media_objects_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'media'
    and array_length(storage.foldername(name), 1) = 2
    and (storage.foldername(name))[2] = (select auth.uid())::text
    and case when (storage.foldername(name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
             then public.is_member(((storage.foldername(name))[1])::uuid)
             else false end
  );
-- Read your own uploads, or any file whose attachment row you're allowed to see.
create policy media_objects_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'media'
    and (
      (storage.foldername(name))[2] = (select auth.uid())::text
      or exists (select 1 from public.media_attachments m where m.storage_path = name)
    )
  );
create policy media_objects_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[2] = (select auth.uid())::text);
-- (No update policy: files can't be overwritten once uploaded.)

-- ---------------------------------------------------------------------------
-- Favourites: private to each person; each kind of thing gets a REAL foreign
-- key (later migrations add diary posts, restorations and wishes).
-- ---------------------------------------------------------------------------
create table public.favourites (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  relationship_id uuid        not null references public.relationships (id) on delete cascade,
  reply_id        uuid        references public.replies (id) on delete cascade,
  created_at      timestamptz not null default now(),
  constraint favourites_one_target check ((reply_id is not null)::int = 1),
  unique (user_id, reply_id)
);
revoke all on public.favourites from anon, authenticated;
grant select, delete on public.favourites to authenticated;
grant insert (user_id, relationship_id, reply_id) on public.favourites to authenticated;
alter table public.favourites enable row level security;

create policy favourites_select on public.favourites
  for select to authenticated using (user_id = (select auth.uid()));
create policy favourites_insert on public.favourites
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and public.is_member(relationship_id)
    and (
      reply_id is null
      or exists (select 1 from public.replies r
                 where r.id = reply_id and r.relationship_id = favourites.relationship_id)
    )
  );
create policy favourites_delete on public.favourites
  for delete to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Realtime: new replies appear without a refresh. Realtime applies the same
-- Row Level Security as ordinary reads, so drafts are never broadcast.
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.replies;
  end if;
end $$;
