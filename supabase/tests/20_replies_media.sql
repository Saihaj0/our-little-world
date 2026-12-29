\set ON_ERROR_STOP on
\set QUIET on
select rel, owner, partner, stranger from test.ctx \gset

-- Fixtures: a released letter and a still-locked one (as superuser).
insert into public.monthsary_letters (relationship_id, author_id, milestone_number, title, content, unlock_at, publication_status) values
  (:'rel', :'owner', 101, 'Open', 'open letter', now() - interval '1 day', 'published'),
  (:'rel', :'owner', 102, 'Locked', 'locked letter', now() + interval '20 days', 'published');
select id as open_letter   from public.monthsary_letters where milestone_number = 101 \gset
select id as locked_letter from public.monthsary_letters where milestone_number = 102 \gset

-- ===== Dumbo writes ====================================================
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'partner', true);

insert into public.replies (relationship_id, author_id, static_kind, static_key, content, publication_status, client_token)
  values (:'rel', :'partner', 'letter', 'letter-miss-me', 'my private draft', 'draft', '00000000-0000-0000-0000-0000000000a1');
insert into public.replies (relationship_id, author_id, monthsary_letter_id, content, publication_status)
  values (:'rel', :'partner', :'open_letter', 'sealed words', 'published');
select test.eq('partner can write a draft and a sealed reply', (select count(*) from public.replies), 2::bigint);

select test.refused('cannot reply as someone else',
  format($f$insert into public.replies (relationship_id, author_id, static_kind, static_key, content, publication_status)
            values (%L, %L, 'letter', 'letter-sad', 'x', 'published')$f$, :'rel', :'owner'));
select test.refused('cannot reply to a locked monthsary letter',
  format($f$insert into public.replies (relationship_id, author_id, monthsary_letter_id, content, publication_status)
            values (%L, %L, %L, 'peek', 'published')$f$, :'rel', :'partner', :'locked_letter'));
select test.refused('a reply needs exactly one parent (none)',
  format($f$insert into public.replies (relationship_id, author_id, content) values (%L, %L, 'x')$f$, :'rel', :'partner'));
select test.refused('a reply needs exactly one parent (two)',
  format($f$insert into public.replies (relationship_id, author_id, monthsary_letter_id, static_kind, static_key, content)
            values (%L, %L, %L, 'letter', 'letter-sad', 'x')$f$, :'rel', :'partner', :'open_letter'));
select test.refused('static key must have a safe shape',
  format($f$insert into public.replies (relationship_id, author_id, static_kind, static_key, content)
            values (%L, %L, 'letter', '../../etc', 'x')$f$, :'rel', :'partner'));
select test.refused('an empty reply cannot be sealed',
  format($f$insert into public.replies (relationship_id, author_id, static_kind, static_key, content, publication_status)
            values (%L, %L, 'memory', 'moment-concert', '   ', 'published')$f$, :'rel', :'partner'));
select test.refused('the same client token cannot create a second reply (double-submit)',
  format($f$insert into public.replies (relationship_id, author_id, static_kind, static_key, content, client_token)
            values (%L, %L, 'letter', 'letter-miss-me', 'again', '00000000-0000-0000-0000-0000000000a1')$f$, :'rel', :'partner'));
select test.refused('author_id cannot be edited after the fact',
  format($f$update public.replies set author_id = %L$f$, :'owner'));
commit;

-- No notification yet: only the sealed reply notifies, the draft does not.
select test.eq('sealing a reply notified Saihaj once; the draft notified no one',
  (select count(*) from public.notifications where recipient_id = :'owner' and notification_type = 'reply'), 1::bigint);
select test.eq('notification wording uses her display name',
  (select message from public.notifications where recipient_id = :'owner' and notification_type = 'reply'),
  'Dumbo left you a little something. 💌');

-- ===== Saihaj reads / cannot touch ====================================
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'owner', true);
select test.eq('owner sees her sealed reply but NOT her draft',
  (select array_agg(content) from public.replies), array['sealed words']);
update public.replies set content = 'vandalised';
select test.eq('owner cannot edit her reply', (select content from public.replies), 'sealed words');
delete from public.replies;
select test.eq('owner cannot delete her reply', (select count(*) from public.replies), 1::bigint);
insert into public.replies (relationship_id, author_id, static_kind, static_key, content, publication_status)
  values (:'rel', :'owner', 'story', 'december-goodbye', 'from him', 'published');
commit;

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'partner', true);
select test.eq('she is notified when he replies',
  (select count(*) from public.notifications where message = 'Saihaj left you a little something. 💌'), 1::bigint);
-- edit own sealed reply: allowed, but never re-notifies; can't go back to draft
update public.replies set content = 'sealed words, edited' where monthsary_letter_id is not null;
select test.eq('author can edit her own sealed reply',
  (select content from public.replies where monthsary_letter_id is not null), 'sealed words, edited');
select test.refused('a sealed reply cannot revert to draft',
  $f$update public.replies set publication_status = 'draft' where monthsary_letter_id is not null$f$);
-- seal the draft
update public.replies set publication_status = 'published' where content = 'my private draft';
commit;
select test.eq('editing did not re-notify; sealing the draft notified once more',
  (select count(*) from public.notifications where recipient_id = :'owner' and notification_type = 'reply'), 2::bigint);

-- ===== Outsiders ========================================================
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'stranger', true);
select test.eq('stranger sees no replies', (select count(*) from public.replies), 0::bigint);
select test.refused('stranger cannot write into the relationship',
  format($f$insert into public.replies (relationship_id, author_id, static_kind, static_key, content)
            values (%L, %L, 'letter', 'letter-sad', 'x')$f$, :'rel', :'stranger'));
commit;
begin;
set local role anon;
select test.refused('anon cannot read replies', 'select * from public.replies');
commit;

-- ===== Preferences are respected =========================================
insert into public.notification_preferences (user_id, replies_enabled) values (:'owner', false)
  on conflict (user_id) do update set replies_enabled = false;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'partner', true);
insert into public.replies (relationship_id, author_id, static_kind, static_key, content, publication_status)
  values (:'rel', :'partner', 'memory', 'moment-concert', 'quiet one', 'published');
commit;
select test.eq('with replies switched off, no notification is created',
  (select count(*) from public.notifications where recipient_id = :'owner' and notification_type = 'reply'), 2::bigint);
update public.notification_preferences set replies_enabled = true where user_id = :'owner';

-- ===== Media attachments + private storage ===============================
select id as sealed_reply from public.replies where monthsary_letter_id = :'open_letter' \gset
select id as draft_reply  from public.replies where content = 'my private draft' \gset
-- a fresh draft she hasn't sealed
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'partner', true);
insert into public.replies (relationship_id, author_id, static_kind, static_key, content)
  values (:'rel', :'partner', 'story', 'december-chapter', 'unsent') returning id as unsent_reply \gset
commit;

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'partner', true);
-- uploads: only into <rel>/<me>/
insert into storage.objects (bucket_id, name) values ('media', :'rel' || '/' || :'partner' || '/photo1.jpg');
insert into storage.objects (bucket_id, name) values ('media', :'rel' || '/' || :'partner' || '/photo2.jpg');
select test.eq('she can upload into her own folder', (select count(*) from storage.objects), 2::bigint);
select test.refused('she cannot upload into HIS folder',
  format($f$insert into storage.objects (bucket_id, name) values ('media', %L)$f$, :'rel' || '/' || :'owner' || '/x.jpg'));
select test.refused('she cannot upload into another relationship''s folder',
  $f$insert into storage.objects (bucket_id, name) values ('media', '99999999-9999-9999-9999-999999999999/22222222-2222-2222-2222-222222222222/x.jpg')$f$);
select test.refused('she cannot upload to a malformed path',
  format($f$insert into storage.objects (bucket_id, name) values ('media', %L)$f$, :'partner' || '/x.jpg'));
select test.refused('she cannot upload nested/odd paths',
  format($f$insert into storage.objects (bucket_id, name) values ('media', %L)$f$, :'rel' || '/' || :'partner' || '/a/b.jpg'));

-- register attachments
insert into public.media_attachments (relationship_id, owner_id, storage_path, media_type, mime_type, file_size, reply_id)
  values (:'rel', :'partner', :'rel' || '/' || :'partner' || '/photo1.jpg', 'image', 'image/jpeg', 1000, :'sealed_reply');
insert into public.media_attachments (relationship_id, owner_id, storage_path, media_type, mime_type, file_size, reply_id)
  values (:'rel', :'partner', :'rel' || '/' || :'partner' || '/photo2.jpg', 'image', 'image/jpeg', 1000, :'unsent_reply');
select test.refused('attachment must be in her own folder',
  format($f$insert into public.media_attachments (relationship_id, owner_id, storage_path, media_type, mime_type, file_size, reply_id)
            values (%L, %L, %L, 'image', 'image/jpeg', 10, %L)$f$, :'rel', :'partner', :'rel' || '/' || :'owner' || '/z.jpg', :'sealed_reply'));
select test.refused('attachment mime must match its type',
  format($f$insert into public.media_attachments (relationship_id, owner_id, storage_path, media_type, mime_type, file_size, reply_id)
            values (%L, %L, %L, 'image', 'audio/webm', 10, %L)$f$, :'rel', :'partner', :'rel' || '/' || :'partner' || '/q.jpg', :'sealed_reply'));
select test.refused('attachment size is capped at 50 MB',
  format($f$insert into public.media_attachments (relationship_id, owner_id, storage_path, media_type, mime_type, file_size, reply_id)
            values (%L, %L, %L, 'video', 'video/mp4', 52428801, %L)$f$, :'rel', :'partner', :'rel' || '/' || :'partner' || '/big.mp4', :'sealed_reply'));
commit;

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'owner', true);
select test.eq('he sees the attachment on her SEALED reply',
  (select count(*) from public.media_attachments where reply_id = :'sealed_reply'), 1::bigint);
select test.eq('he does NOT see the attachment on her unsent reply',
  (select count(*) from public.media_attachments where reply_id = :'unsent_reply'), 0::bigint);
select test.eq('he can read the sealed attachment''s file',
  (select count(*) from storage.objects where name = :'rel' || '/' || :'partner' || '/photo1.jpg'), 1::bigint);
select test.eq('he cannot read the file of her unsent reply',
  (select count(*) from storage.objects where name = :'rel' || '/' || :'partner' || '/photo2.jpg'), 0::bigint);
select test.refused('he cannot attach media to HER reply',
  format($f$insert into public.media_attachments (relationship_id, owner_id, storage_path, media_type, mime_type, file_size, reply_id)
            values (%L, %L, %L, 'image', 'image/jpeg', 10, %L)$f$, :'rel', :'owner', :'rel' || '/' || :'owner' || '/h.jpg', :'sealed_reply'));
delete from public.media_attachments;
select test.eq('he cannot delete her attachment', (select count(*) from public.media_attachments), 1::bigint);
commit;

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'stranger', true);
select test.eq('stranger sees no attachments', (select count(*) from public.media_attachments), 0::bigint);
select test.eq('stranger sees no files', (select count(*) from storage.objects), 0::bigint);
commit;
begin;
set local role anon;
select test.refused('anon cannot list files', 'select * from storage.objects');
commit;

-- ===== Favourites ========================================================
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'owner', true);
insert into public.favourites (relationship_id, reply_id) values (:'rel', :'sealed_reply');
select test.eq('he can favourite her sealed reply', (select count(*) from public.favourites), 1::bigint);
select test.refused('favouriting twice is refused',
  format('insert into public.favourites (relationship_id, reply_id) values (%L, %L)', :'rel', :'sealed_reply'));
select test.refused('he cannot favourite her unsent reply',
  format('insert into public.favourites (relationship_id, reply_id) values (%L, %L)', :'rel', :'unsent_reply'));
select test.refused('he cannot favourite as her',
  format('insert into public.favourites (user_id, relationship_id, reply_id) values (%L, %L, %L)', :'partner', :'rel', :'sealed_reply'));
commit;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'partner', true);
select test.eq('his favourites are private to him', (select count(*) from public.favourites), 0::bigint);
commit;

-- ===== The release job honours preferences too ===========================
update public.notification_preferences set letters_enabled = false where user_id = :'partner';
select test.eq('letters switched off: the release job creates nothing for her',
  (select count(*) from public.notifications where recipient_id = :'partner' and notification_type = 'monthsary_letter'
     and related_entity_id = :'open_letter'), 0::bigint);
select public.release_due_letters();
select test.eq('...even when the job runs',
  (select count(*) from public.notifications where recipient_id = :'partner' and related_entity_id = :'open_letter'), 0::bigint);
update public.notification_preferences set letters_enabled = true where user_id = :'partner';
select public.release_due_letters();
select public.release_due_letters();
select test.eq('letters on again: one notification, even after two runs',
  (select count(*) from public.notifications where recipient_id = :'partner' and related_entity_id = :'open_letter'), 1::bigint);

\echo done
