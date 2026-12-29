-- =============================================================================
-- Our Little World — 0004 photographs and voice notes on monthsary letters
--
-- Same rule as everywhere else: a file is visible exactly when its parent is.
-- A letter's attachments are therefore invisible to Dumbo until the letter is
-- published AND its unlock time has passed — enforced here, in the database.
-- Only the owner can attach files to a letter.
-- =============================================================================

alter table public.media_attachments
  add column letter_id uuid references public.monthsary_letters (id) on delete cascade;
create index media_letter_idx on public.media_attachments (letter_id);

alter table public.media_attachments drop constraint media_one_parent;
alter table public.media_attachments add constraint media_one_parent
  check ((reply_id is not null)::int + (letter_id is not null)::int = 1);

grant insert (letter_id) on public.media_attachments to authenticated;

drop policy media_select on public.media_attachments;
create policy media_select on public.media_attachments
  for select to authenticated
  using (
    public.is_member(relationship_id)
    and (
      owner_id = (select auth.uid())
      or (reply_id  is not null and exists (select 1 from public.replies r           where r.id = reply_id))
      or (letter_id is not null and exists (select 1 from public.monthsary_letters l where l.id = letter_id))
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
    )
  );
