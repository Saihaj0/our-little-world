\set ON_ERROR_STOP on
\set QUIET on
select rel, owner, partner, stranger from test.ctx \gset

insert into public.monthsary_letters (relationship_id, author_id, milestone_number, title, content, unlock_at, publication_status) values
  (:'rel', :'owner', 201, 'Out',     'released',  now() - interval '1 day',  'published'),
  (:'rel', :'owner', 202, 'Draft',   'drafty',    now() - interval '1 day',  'draft'),
  (:'rel', :'owner', 203, 'Future',  'later',     now() + interval '9 days', 'published');
select id as l_out from public.monthsary_letters where milestone_number = 201 \gset
select id as l_draft from public.monthsary_letters where milestone_number = 202 \gset
select id as l_future from public.monthsary_letters where milestone_number = 203 \gset

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'owner', true);
insert into storage.objects (bucket_id, name) values
  ('media', :'rel' || '/' || :'owner' || '/o1.jpg'), ('media', :'rel' || '/' || :'owner' || '/o2.jpg'), ('media', :'rel' || '/' || :'owner' || '/o3.webm');
insert into public.media_attachments (relationship_id, owner_id, storage_path, media_type, mime_type, file_size, letter_id) values
  (:'rel', :'owner', :'rel' || '/' || :'owner' || '/o1.jpg', 'image', 'image/jpeg', 100, :'l_out'),
  (:'rel', :'owner', :'rel' || '/' || :'owner' || '/o2.jpg', 'image', 'image/jpeg', 100, :'l_draft'),
  (:'rel', :'owner', :'rel' || '/' || :'owner' || '/o3.webm', 'audio', 'audio/webm', 100, :'l_future');
select test.eq('owner can attach files to any of his letters', (select count(*) from public.media_attachments where letter_id is not null), 3::bigint);
select test.refused('an attachment needs exactly one parent (none)',
  format($f$insert into public.media_attachments (relationship_id, owner_id, storage_path, media_type, mime_type, file_size)
            values (%L, %L, %L, 'image', 'image/jpeg', 1)$f$, :'rel', :'owner', :'rel' || '/' || :'owner' || '/o9.jpg'));
commit;

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'partner', true);
select test.eq('Dumbo sees only the released letter''s attachment',
  (select count(*) from public.media_attachments where letter_id is not null), 1::bigint);
select test.eq('she can open the released letter''s photo',
  (select count(*) from storage.objects where name like '%/o1.jpg'), 1::bigint);
select test.eq('she cannot open the draft letter''s photo',
  (select count(*) from storage.objects where name like '%/o2.jpg'), 0::bigint);
select test.eq('she cannot open the FUTURE letter''s voice note',
  (select count(*) from storage.objects where name like '%/o3.webm'), 0::bigint);
insert into storage.objects (bucket_id, name) values ('media', :'rel' || '/' || :'partner' || '/p1.jpg');
select test.refused('she cannot attach files to his letter',
  format($f$insert into public.media_attachments (relationship_id, owner_id, storage_path, media_type, mime_type, file_size, letter_id)
            values (%L, %L, %L, 'image', 'image/jpeg', 1, %L)$f$, :'rel', :'partner', :'rel' || '/' || :'partner' || '/p1.jpg', :'l_out'));
delete from public.media_attachments where owner_id = :'owner';
commit;

select test.eq('her delete attempt removed none of his attachments',
  (select count(*) from public.media_attachments where owner_id = :'owner' and letter_id is not null), 3::bigint);

-- Time passes: the future letter's unlock moment arrives (database clock).
update public.monthsary_letters set unlock_at = now() - interval '1 second' where id = :'l_future';
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'partner', true);
select test.eq('once unlocked, its voice note becomes available too',
  (select count(*) from storage.objects where name like '%/o3.webm'), 1::bigint);
commit;
-- ...and the owner pulling a letter back to draft hides it again.
update public.monthsary_letters set publication_status = 'draft' where id = :'l_out';
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'partner', true);
select test.eq('un-publishing a letter hides its photo again',
  (select count(*) from storage.objects where name like '%/o1.jpg'), 0::bigint);
commit;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'stranger', true);
select test.eq('stranger sees no letter attachments', (select count(*) from public.media_attachments where letter_id is not null), 0::bigint);
commit;
