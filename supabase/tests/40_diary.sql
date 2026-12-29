\set ON_ERROR_STOP on
\set QUIET on
select rel, owner, partner, stranger from test.ctx \gset
delete from public.notifications;

-- ===== Drafts are private; a blank post can't be published ==============
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'partner', true);
insert into public.daily_posts (relationship_id, author_id, content, mood, location_text)
  values (:'rel', :'partner', 'coffee at the window, wishing you were here', 'missing_you', 'Mumbai') returning id as p1 \gset
insert into public.daily_posts (relationship_id, author_id, content) values (:'rel', :'partner', '') returning id as p_blank \gset
insert into public.media_attachments (relationship_id, owner_id, storage_path, media_type, mime_type, file_size, post_id)
  values (:'rel', :'partner', :'rel' || '/' || :'partner' || '/diary1.jpg', 'image', 'image/jpeg', 1000, :'p1');
select test.refused('an empty moment cannot be published',
  format($f$update public.daily_posts set status = 'published' where id = %L$f$, :'p_blank'));
select test.refused('an unknown mood is refused',
  format($f$update public.daily_posts set mood = 'furious' where id = %L$f$, :'p1'));
commit;

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'owner', true);
select test.eq('Saihaj cannot see her drafts', (select count(*) from public.daily_posts), 0::bigint);
select test.eq('...nor the photo attached to her draft', (select count(*) from public.media_attachments where post_id is not null), 0::bigint);
commit;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'stranger', true);
select test.eq('a stranger sees no posts', (select count(*) from public.daily_posts), 0::bigint);
select test.refused('a stranger cannot post into the relationship',
  format($f$insert into public.daily_posts (relationship_id, author_id, content, status) values (%L, %L, 'hi', 'published')$f$, :'rel', :'stranger'));
commit;
select test.eq('no notification for a draft', (select count(*) from public.notifications where notification_type <> 'collectible'), 0::bigint);

-- ===== Publish ===========================================================
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'partner', true);
update public.daily_posts set status = 'published' where id = :'p1';
update public.daily_posts set status = 'published' where id = :'p_blank' and false;
-- a photo-only post (no words) is fine because it has a file
insert into public.daily_posts (relationship_id, author_id, content) values (:'rel', :'partner', '') returning id as p_photo \gset
insert into public.media_attachments (relationship_id, owner_id, storage_path, media_type, mime_type, file_size, post_id)
  values (:'rel', :'partner', :'rel' || '/' || :'partner' || '/diary2.jpg', 'image', 'image/jpeg', 1000, :'p_photo');
update public.daily_posts set status = 'published' where id = :'p_photo';
commit;
select test.eq('Saihaj got ONE notification per published post (2 posts)',
  (select count(*) from public.notifications where recipient_id = :'owner' and notification_type = 'diary_post'), 2::bigint);

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'partner', true);
update public.daily_posts set content = content || ' (edited)' where id = :'p1';
select test.refused('a published moment cannot go back to a draft',
  format($f$update public.daily_posts set status = 'draft' where id = %L$f$, :'p1'));
select test.refused('the author cannot reassign a post to someone else',
  format($f$update public.daily_posts set author_id = %L where id = %L$f$, :'owner', :'p1'));
commit;
select test.eq('editing did not re-notify',
  (select count(*) from public.notifications where recipient_id = :'owner' and notification_type = 'diary_post'), 2::bigint);

-- ===== The other person sees published posts and their media; cannot tamper ===
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'owner', true);
select test.eq('Saihaj sees her two published posts', (select count(*) from public.daily_posts), 2::bigint);
select test.eq('...and their photos', (select count(*) from public.media_attachments where post_id is not null), 2::bigint);
update public.daily_posts set content = 'vandalised';
select test.eq('he cannot edit her post', (select count(*) from public.daily_posts where content = 'vandalised'), 0::bigint);
delete from public.daily_posts;
select test.eq('he cannot delete her post', (select count(*) from public.daily_posts), 2::bigint);
select test.refused('he cannot attach a file to HER post',
  format($f$insert into public.media_attachments (relationship_id, owner_id, storage_path, media_type, mime_type, file_size, post_id)
            values (%L, %L, %L, 'image', 'image/jpeg', 10, %L)$f$, :'rel', :'owner', :'rel' || '/' || :'owner' || '/sneaky.jpg', :'p1'));
commit;

-- ===== Reactions: one each, no spoofing =================================
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'owner', true);
insert into public.post_reactions (post_id, reaction_type) values (:'p1', 'love');
select test.refused('a second reaction on the same post is refused (no duplicates)',
  format($f$insert into public.post_reactions (post_id, reaction_type) values (%L, 'hug')$f$, :'p1'));
update public.post_reactions set reaction_type = 'hug' where post_id = :'p1';
select test.eq('changing a reaction replaces it', (select reaction_type from public.post_reactions where post_id = :'p1'), 'hug');
select test.refused('he cannot react as her',
  format($f$insert into public.post_reactions (post_id, user_id, reaction_type) values (%L, %L, 'love')$f$, :'p_photo', :'partner'));
select test.refused('unknown reaction types are refused',
  format($f$insert into public.post_reactions (post_id, reaction_type) values (%L, 'boo')$f$, :'p_photo'));
commit;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'partner', true);
select test.eq('she sees his reaction', (select reaction_type from public.post_reactions where post_id = :'p1'), 'hug');
update public.post_reactions set reaction_type = 'funny' where post_id = :'p1';
select test.eq('she cannot change HIS reaction', (select reaction_type from public.post_reactions where post_id = :'p1'), 'hug');
commit;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'stranger', true);
select test.eq('a stranger sees no reactions', (select count(*) from public.post_reactions), 0::bigint);
commit;

-- ===== Reactions/replies cannot reach a draft ===========================
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'partner', true);
insert into public.daily_posts (relationship_id, author_id, content) values (:'rel', :'partner', 'not yet') returning id as p_draft \gset
commit;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'owner', true);
select test.refused('he cannot react to her draft',
  format($f$insert into public.post_reactions (post_id, reaction_type) values (%L, 'love')$f$, :'p_draft'));
select test.refused('he cannot reply to her draft',
  format($f$insert into public.replies (relationship_id, author_id, post_id, content) values (%L, %L, %L, 'peek')$f$, :'rel', :'owner', :'p_draft'));
select test.refused('he cannot keep her draft as a memory',
  format($f$insert into public.kept_memories (relationship_id, post_id) values (%L, %L)$f$, :'rel', :'p_draft'));
commit;

-- ===== Replies to a post ================================================
delete from public.notifications;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'owner', true);
insert into public.replies (relationship_id, author_id, post_id, content, publication_status)
  values (:'rel', :'owner', :'p1', 'I wish I was there too', 'published');
select test.refused('a reply cannot have two parents',
  format($f$insert into public.replies (relationship_id, author_id, post_id, static_kind, static_key, content) values (%L, %L, %L, 'letter', 'letter-sad', 'x')$f$, :'rel', :'owner', :'p1'));
commit;
select test.eq('she is notified of his reply to her post',
  (select count(*) from public.notifications where recipient_id = :'partner' and notification_type = 'reply'), 1::bigint);
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'partner', true);
select test.eq('she can read the reply on her post', (select count(*) from public.replies where post_id = :'p1'), 1::bigint);
commit;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'stranger', true);
select test.eq('a stranger sees no replies to posts', (select count(*) from public.replies where post_id is not null), 0::bigint);
commit;

-- ===== Keeping a moment as a memory reuses its media ====================
select count(*) as media_before from public.media_attachments \gset
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'owner', true);
insert into public.kept_memories (relationship_id, post_id, title) values (:'rel', :'p1', 'The coffee morning');
select test.refused('the same moment cannot be kept twice',
  format($f$insert into public.kept_memories (relationship_id, post_id) values (%L, %L)$f$, :'rel', :'p1'));
select test.refused('he cannot keep a moment as someone else',
  format($f$insert into public.kept_memories (relationship_id, post_id, kept_by) values (%L, %L, %L)$f$, :'rel', :'p_photo', :'partner'));
commit;
select test.eq('keeping a moment did not duplicate any media',
  (select count(*) from public.media_attachments), :'media_before'::bigint);
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'partner', true);
select test.eq('she sees the kept memory too', (select title from public.kept_memories), 'The coffee morning');
delete from public.kept_memories;
select test.eq('only the person who kept it can un-keep it', (select count(*) from public.kept_memories), 1::bigint);
commit;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'stranger', true);
select test.eq('a stranger sees no kept memories', (select count(*) from public.kept_memories), 0::bigint);
commit;

-- ===== Favourites on posts are private ==================================
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'owner', true);
insert into public.favourites (relationship_id, post_id) values (:'rel', :'p1');
select test.refused('a post can be favourited only once',
  format($f$insert into public.favourites (relationship_id, post_id) values (%L, %L)$f$, :'rel', :'p1'));
select test.refused('he cannot favourite her draft',
  format($f$insert into public.favourites (relationship_id, post_id) values (%L, %L)$f$, :'rel', :'p_draft'));
commit;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'partner', true);
select test.eq('her favourites do not include his', (select count(*) from public.favourites where post_id is not null), 0::bigint);
commit;

-- ===== The calendar day is in India Standard Time =======================
-- (a draft keeps the day it was created; publishing stamps the real publish time)
insert into public.daily_posts (relationship_id, author_id, content, created_at)
  values (:'rel', :'partner', 'late night', timestamptz '2026-12-31 19:00:00+00');
select test.eq('19:00 UTC on 31 Dec is already 1 Jan in India',
  (select posted_on from public.daily_posts where content = 'late night'), date '2027-01-01');


-- ===== Preferences ======================================================
delete from public.notifications;
insert into public.notification_preferences (user_id, diary_enabled) values (:'owner', false)
  on conflict (user_id) do update set diary_enabled = false;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'partner', true);
insert into public.daily_posts (relationship_id, author_id, content, status) values (:'rel', :'partner', 'quiet one', 'published');
commit;
select test.eq('with diary updates switched off, no notification', (select count(*) from public.notifications where recipient_id = :'owner' and notification_type <> 'collectible'), 0::bigint);
update public.notification_preferences set diary_enabled = true where user_id = :'owner';

-- ===== Deleting a post removes what hangs off it ========================
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'partner', true);
delete from public.daily_posts where id = :'p1';
commit;
select test.eq('its photo, reaction, reply and kept memory went with it',
  (select (select count(*) from public.media_attachments where post_id = :'p1')
        + (select count(*) from public.post_reactions where post_id = :'p1')
        + (select count(*) from public.replies where post_id = :'p1')
        + (select count(*) from public.kept_memories where post_id = :'p1')), 0::bigint);
