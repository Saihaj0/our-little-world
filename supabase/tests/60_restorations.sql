\set ON_ERROR_STOP on
\set QUIET on
select rel, owner, partner, stranger from test.ctx \gset
delete from public.notifications;

-- ===== Creating a restoration (a private draft) ===========================
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'owner', true);
insert into public.memory_restorations (relationship_id, creator_id, title, date_precision, approx_text)
  values (:'rel', :'owner', 'A sample restoration', 'approximate', 'around summer') returning id as r1 \gset
insert into public.restoration_questions (restoration_id, question_text, display_order) values (:'r1', 'Q one?', 1) returning id as q1 \gset
insert into public.restoration_questions (restoration_id, question_text, display_order) values (:'r1', 'Q two?', 2) returning id as q2 \gset
insert into public.restoration_questions (restoration_id, question_text, display_order, is_custom) values (:'r1', 'A custom one?', 3, true) returning id as q3 \gset
select test.refused('a blank title is refused', format($f$insert into public.memory_restorations (relationship_id, creator_id, title) values (%L, %L, '  ')$f$, :'rel', :'owner'));
select test.refused('an unknown date precision is refused', format($f$update public.memory_restorations set date_precision = 'whenever' where id = %L$f$, :'r1'));
select test.refused('a photo path outside /photos is refused', format($f$update public.memory_restorations set static_photo_src = '/photos/../../etc/passwd' where id = %L$f$, :'r1'));
select test.refused('he cannot make himself "completed" by editing status', format($f$update public.memory_restorations set status = 'completed' where id = %L$f$, :'r1'));
select test.refused('opening without an original photograph is refused', format($f$select public.open_restoration(%L)$f$, :'r1'));
commit;

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'partner', true);
select test.eq('Dumbo cannot see his draft', (select count(*) from public.memory_restorations), 0::bigint);
select test.eq('...nor its questions', (select count(*) from public.restoration_questions), 0::bigint);
select test.refused('she cannot add a question to his draft', format($f$insert into public.restoration_questions (restoration_id, question_text, display_order) values (%L, 'sneaky', 9)$f$, :'r1'));
select test.refused('she cannot open his draft', format($f$select public.open_restoration(%L)$f$, :'r1'));
commit;

-- the original photograph: uploaded by the creator
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'owner', true);
insert into public.media_attachments (relationship_id, owner_id, storage_path, media_type, mime_type, file_size, restoration_id)
  values (:'rel', :'owner', :'rel' || '/' || :'owner' || '/orig.jpg', 'image', 'image/jpeg', 1000, :'r1');
commit;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'partner', true);
select test.eq('Dumbo cannot see the draft''s photograph', (select count(*) from public.media_attachments where restoration_id is not null), 0::bigint);
commit;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'stranger', true);
select test.eq('a stranger sees no restorations', (select count(*) from public.memory_restorations), 0::bigint);
select test.refused('a stranger cannot open one', format($f$select public.open_restoration(%L)$f$, :'r1'));
commit;

-- ===== Inviting ===========================================================
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'owner', true);
select public.open_restoration(:'r1');
select test.eq('it is now open', (select status from public.memory_restorations where id = :'r1'), 'open');
select test.refused('it cannot be opened twice', format($f$select public.open_restoration(%L)$f$, :'r1'));
update public.memory_restorations set title = 'x' where id = :'r1';
select test.eq('a creator cannot edit the title once it is open', (select count(*) from public.memory_restorations where title = 'x'), 0::bigint);
commit;
select test.eq('she is invited, with the wording from the brief',
  (select message from public.notifications where recipient_id = :'partner' and notification_type = 'restoration_invite'), 'Saihaj wants to remember a little moment with you. 📷');

-- ===== Independent perspectives ★ ==========================================
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'owner', true);
insert into public.restoration_answers (restoration_id, question_id, answer_text) values (:'r1', :'q1', 'HIS-SECRET-ONE');
insert into public.restoration_answers (restoration_id, question_id, answer_text) values (:'r1', :'q3', 'HIS-SECRET-THREE');
select test.refused('he cannot write an answer as her', format($f$insert into public.restoration_answers (restoration_id, question_id, author_id, answer_text) values (%L, %L, %L, 'forged')$f$, :'r1', :'q2', :'partner'));
select test.refused('an empty answer is refused (skip the question instead)', format($f$insert into public.restoration_answers (restoration_id, question_id, answer_text) values (%L, %L, '  ')$f$, :'r1', :'q2'));
select test.refused('he cannot answer the same question twice', format($f$insert into public.restoration_answers (restoration_id, question_id, answer_text) values (%L, %L, 'again')$f$, :'r1', :'q1'));
update public.restoration_answers set answer_text = 'HIS-SECRET-ONE (edited)' where question_id = :'q1';
select test.eq('he can edit his own draft answer', (select answer_text from public.restoration_answers where question_id = :'q1'), 'HIS-SECRET-ONE (edited)');
commit;

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'partner', true);
select test.eq('Dumbo sees the open restoration', (select count(*) from public.memory_restorations), 1::bigint);
select test.eq('she sees the questions', (select count(*) from public.restoration_questions), 3::bigint);
select test.eq('★ she cannot read ANY of his draft answers', (select count(*) from public.restoration_answers), 0::bigint);
select test.eq('★ ...not even by asking for his answer directly', (select count(*) from public.restoration_answers where question_id = :'q1'), 0::bigint);
select test.eq('★ ...not even by searching their text', (select count(*) from public.restoration_answers where answer_text like '%SECRET%'), 0::bigint);
update public.restoration_answers set answer_text = 'overwritten by her';
delete from public.restoration_answers;
insert into public.restoration_answers (restoration_id, question_id, answer_text) values (:'r1', :'q1', 'HER-SECRET-ONE');
insert into public.restoration_answers (restoration_id, question_id, answer_text) values (:'r1', :'q2', 'HER-SECRET-TWO');
select test.eq('she sees only her own two answers', (select count(*) from public.restoration_answers), 2::bigint);
commit;
select test.eq('...and her attempts to overwrite or delete his answers did nothing',
  (select count(*) from public.restoration_answers where answer_text like 'HIS-SECRET%'), 2::bigint);

-- Submit: Saihaj first
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'owner', true);
select test.eq('his submission does not complete it (hers is missing)', public.submit_perspective(:'r1'), false);
select test.refused('he cannot submit twice', format($f$select public.submit_perspective(%L)$f$, :'r1'));
update public.restoration_answers set answer_text = 'sneaky edit';
select test.eq('after submitting he cannot edit his answers', (select count(*) from public.restoration_answers where answer_text = 'sneaky edit'), 0::bigint);
select test.refused('...or add another', format($f$insert into public.restoration_answers (restoration_id, question_id, answer_text) values (%L, %L, 'late')$f$, :'r1', :'q2'));
delete from public.restoration_answers;
select test.eq('...or delete them', (select count(*) from public.restoration_answers where author_id = :'owner'), 2::bigint);
commit;
select test.eq('still not completed after one submission', (select status from public.memory_restorations where id = :'r1'), 'open');
select test.eq('no "ready" notification yet', (select count(*) from public.notifications where notification_type = 'restoration_ready'), 0::bigint);

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'partner', true);
select test.eq('★ even after he has submitted, she still cannot read his answers', (select count(*) from public.restoration_answers where author_id = :'owner'), 0::bigint);
select test.eq('she can see THAT he has submitted', (select count(*) from public.restoration_submissions where user_id = :'owner'), 1::bigint);
select test.eq('...and only that: submissions hold no words', (select count(*) from information_schema.columns where table_name = 'restoration_submissions' and column_name like '%text%'), 0::bigint);
commit;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'stranger', true);
select test.eq('a stranger sees no submissions', (select count(*) from public.restoration_submissions), 0::bigint);
select test.refused('a stranger cannot submit', format($f$select public.submit_perspective(%L)$f$, :'r1'));
commit;

-- Then Dumbo: completes it
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'partner', true);
select test.refused('she cannot add extra media before it is completed',
  format($f$insert into public.media_attachments (relationship_id, owner_id, storage_path, media_type, mime_type, file_size, restoration_id)
            values (%L, %L, %L, 'image', 'image/jpeg', 10, %L)$f$, :'rel', :'partner', :'rel' || '/' || :'partner' || '/early.jpg', :'r1'));
select test.eq('her submission completes it', public.submit_perspective(:'r1'), true);
commit;
select test.eq('status is completed with a timestamp', (select status || ':' || (completed_at is not null)::text from public.memory_restorations where id = :'r1'), 'completed:true');
select test.eq('both people got exactly one "ready" notification',
  (select count(*) from public.notifications where notification_type = 'restoration_ready' and message = 'Two hearts, one memory. Your restored memory is ready.'), 2::bigint);
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'owner', true);
select test.eq('★ now Saihaj reads all four answers', (select count(*) from public.restoration_answers), 4::bigint);
select test.refused('a completed restoration cannot be submitted again', format($f$select public.submit_perspective(%L)$f$, :'r1'));
update public.restoration_answers set answer_text = 'rewriting history';
select test.eq('answers are locked after completion', (select count(*) from public.restoration_answers where answer_text = 'rewriting history'), 0::bigint);
select test.refused('and its status cannot be changed by hand', format($f$update public.memory_restorations set status = 'open', completed_at = null where id = %L$f$, :'r1'));
delete from public.memory_restorations;
select test.eq('a completed memory cannot be deleted', (select count(*) from public.memory_restorations), 1::bigint);
commit;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'partner', true);
select test.eq('★ and Dumbo reads all four too', (select count(*) from public.restoration_answers), 4::bigint);
commit;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'stranger', true);
select test.eq('a stranger still sees nothing', (select count(*) from public.restoration_answers), 0::bigint);
commit;
begin;
set local role anon;
select test.refused('anonymous visitors cannot read answers', 'select * from public.restoration_answers');
commit;

-- ===== Shared caption: no silent overwrites ==============================
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'owner', true);
select test.eq('first caption edit (version 0 → 1)', public.update_shared_caption(:'r1', 0, 'Saihaj''s caption'), 1);
commit;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'partner', true);
select test.refused('editing from a stale version is refused, not overwritten', format($f$select public.update_shared_caption(%L, 0, 'Dumbo''s stale caption')$f$, :'r1'));
select test.eq('...his caption is intact', (select shared_caption from public.memory_restorations where id = :'r1'), 'Saihaj''s caption');
select test.eq('with the current version she can edit', public.update_shared_caption(:'r1', 1, 'Our caption'), 2);
select test.refused('too-long captions are refused', format($f$select public.update_shared_caption(%L, 2, %L)$f$, :'r1', repeat('x', 1001)));
commit;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'stranger', true);
select test.refused('a stranger cannot edit the caption', format($f$select public.update_shared_caption(%L, 2, 'hax')$f$, :'r1'));
select test.refused('a stranger cannot put it on the timeline', format($f$select public.set_restoration_timeline(%L, true)$f$, :'r1'));
commit;

-- ===== Timeline, extra media, replies, favourites ========================
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'partner', true);
select public.set_restoration_timeline(:'r1', true);
select test.eq('either person can add it to the timeline', (select show_in_timeline from public.memory_restorations where id = :'r1'), true);
insert into public.media_attachments (relationship_id, owner_id, storage_path, media_type, mime_type, file_size, restoration_id)
  values (:'rel', :'partner', :'rel' || '/' || :'partner' || '/extra.jpg', 'image', 'image/jpeg', 1000, :'r1');
insert into public.replies (relationship_id, author_id, restoration_id, content, publication_status) values (:'rel', :'partner', :'r1', 'what a day', 'published');
insert into public.favourites (relationship_id, restoration_id) values (:'rel', :'r1');
commit;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'owner', true);
select test.eq('he sees her extra photo and her reply', (select (select count(*) from public.media_attachments where storage_path like '%extra.jpg') + (select count(*) from public.replies where restoration_id is not null)), 2::bigint);
select test.eq('her favourite is private to her', (select count(*) from public.favourites where restoration_id is not null), 0::bigint);
commit;

-- ===== Deleting an unfinished one ========================================
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'owner', true);
insert into public.memory_restorations (relationship_id, creator_id, title, static_photo_src) values (:'rel', :'owner', 'Second one', '/photos/IMG_9418.jpg') returning id as r2 \gset
insert into public.restoration_questions (restoration_id, question_text, display_order) values (:'r2', 'Only question?', 1);
select public.open_restoration(:'r2');
commit;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'partner', true);
delete from public.memory_restorations where id = :'r2';
select test.eq('Dumbo cannot delete his open restoration', (select count(*) from public.memory_restorations where id = :'r2'), 1::bigint);
select test.refused('she cannot submit with no answers', format($f$select public.submit_perspective(%L)$f$, :'r2'));
commit;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'owner', true);
delete from public.memory_restorations where id = :'r2';
select test.eq('its creator can delete an unfinished one (using an existing site photo, no upload needed)', (select count(*) from public.memory_restorations where id = :'r2'), 0::bigint);
commit;

-- ===== Preferences ========================================================
delete from public.notifications;
insert into public.notification_preferences (user_id, restorations_enabled) values (:'partner', false)
  on conflict (user_id) do update set restorations_enabled = false;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'owner', true);
insert into public.memory_restorations (relationship_id, creator_id, title, static_photo_src) values (:'rel', :'owner', 'Third', '/photos/IMG_9418.jpg') returning id as r3 \gset
insert into public.restoration_questions (restoration_id, question_text, display_order) values (:'r3', 'Q?', 1);
select public.open_restoration(:'r3');
commit;
select test.eq('with restoration updates off, no invitation notification', (select count(*) from public.notifications where recipient_id = :'partner' and notification_type <> 'collectible'), 0::bigint);
update public.notification_preferences set restorations_enabled = true where user_id = :'partner';
