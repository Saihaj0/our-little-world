\set ON_ERROR_STOP on
\set QUIET on
select rel, owner, partner, stranger from test.ctx \gset

-- A second, completely separate relationship so every award can be checked from zero.
insert into auth.users (id, email) values
  ('44444444-4444-4444-4444-444444444444', 'saihaj2@example.test'),
  ('55555555-5555-5555-5555-555555555555', 'dumbo2@example.test');
select public.bootstrap_relationship('saihaj2@example.test', 'dumbo2@example.test', date '2025-01-01') as rel2 \gset
\set o2 '44444444-4444-4444-4444-444444444444'
\set p2 '55555555-5555-5555-5555-555555555555'

-- ===== The catalog and the unlocked list cannot be written through the API ====
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'owner', true);
select test.eq('the catalog has the eight keepsakes from the brief', (select count(*) from public.collectible_catalog), 8::bigint);
select test.refused('he cannot add to the catalog', $f$insert into public.collectible_catalog (id, name, description, asset_path, unlock_condition, event_key, sort_order) values ('free_gift', 'x', 'x', 'x', 'x', 'free', 99)$f$);
select test.refused('he cannot edit the catalog', $f$update public.collectible_catalog set unlock_condition = 'nothing'$f$);
select test.refused('he cannot delete from the catalog', $f$delete from public.collectible_catalog$f$);
select test.refused('he cannot insert an unlocked keepsake', format($f$insert into public.unlocked_collectibles (relationship_id, collectible_id) values (%L, 'golden_heart')$f$, :'rel'));
select test.refused('he cannot edit an unlocked keepsake', $f$update public.unlocked_collectibles set unlocked_at = now()$f$);
select test.refused('he cannot delete an unlocked keepsake', $f$delete from public.unlocked_collectibles$f$);
select test.refused('he cannot call the award function directly', format($f$select public.award_collectible(%L, 'first_anniversary', null)$f$, :'rel'));
select test.refused('he cannot call the time-based award function directly', format($f$select public.award_due_collectibles(%L)$f$, :'rel'));
select test.refused('he cannot insert a reunion row directly', format($f$insert into public.reunions (relationship_id, met_on, confirmed_by) values (%L, current_date, %L)$f$, :'rel', :'owner'));
commit;
begin;
set local role anon;
select test.refused('anon cannot read the unlocked list', 'select * from public.unlocked_collectibles');
select test.refused('anon cannot read characters', 'select * from public.character_profiles');
select test.refused('anon cannot read the room', 'select * from public.room_layouts');
commit;

-- ===== Real events that already happened in the first relationship ============
-- (earlier test files published a post, sealed a reply, completed a restoration, completed a sky session, fulfilled a wish)
select test.eq('each keepsake appears at most once', (select max(n) from (select count(*) n from public.unlocked_collectibles group by relationship_id, collectible_id) x), 1::bigint);
-- (Some of those source rows were deleted again by later tests, so here we only check each keepsake was awarded WITH a source event; the exact event-to-award link is proven from zero for rel2 below.)
select test.eq('the five event keepsakes already exist in rel1, each with a source event',
  (select count(*) from public.unlocked_collectibles where relationship_id = :'rel' and source_event_id is not null
     and collectible_id in ('polaroid_camera', 'little_mailbox', 'framed_photograph', 'moon_decoration', 'golden_star')), 5::bigint);
select test.eq('nothing was unlocked for the anniversary, the reunion or a monthsary without that event yet',
  (select count(*) from public.unlocked_collectibles where relationship_id = :'rel' and collectible_id in ('golden_heart', 'travel_suitcase')), 0::bigint);

-- ===== Time-based events: only when the fact is true; idempotent =============
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'owner', true);
select public.sync_collectibles();
commit;
select count(*) as after_first from public.unlocked_collectibles where relationship_id = :'rel' \gset
select count(*) as notes_first from public.notifications where notification_type = 'collectible' \gset
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'owner', true);
select public.sync_collectibles();
select public.sync_collectibles();
commit;
select test.eq('a monthsary keepsake exists exactly when a letter has really opened',
  exists (select 1 from public.unlocked_collectibles where relationship_id = :'rel' and collectible_id = 'matching_outfit'),
  exists (select 1 from public.monthsary_letters where relationship_id = :'rel' and publication_status = 'published' and unlock_at <= now()));
select test.eq('syncing again (and again) adds no keepsakes', (select count(*) from public.unlocked_collectibles where relationship_id = :'rel'), :after_first::bigint);
select test.eq('...and no notifications', (select count(*) from public.notifications where notification_type = 'collectible'), :notes_first::bigint);
select test.eq('the first anniversary (1 Jul 2027) has not happened, so no golden heart',
  (select count(*) from public.unlocked_collectibles where relationship_id = :'rel' and collectible_id = 'golden_heart'), 0::bigint);
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'stranger', true);
select test.refused('a stranger cannot sync', 'select public.sync_collectibles()');
select test.eq('a stranger sees no keepsakes', (select count(*) from public.unlocked_collectibles), 0::bigint);
select test.eq('a stranger sees no characters', (select count(*) from public.character_profiles), 0::bigint);
commit;

-- ===== The second relationship: start 2025-01-01, so its anniversary has passed ====
select test.eq('rel2 starts with nothing unlocked', (select count(*) from public.unlocked_collectibles where relationship_id = :'rel2'), 0::bigint);
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'o2', true);
-- a draft post is not an event
insert into public.daily_posts (relationship_id, author_id, content, status) values (:'rel2', :'o2', 'draft words', 'draft') returning id as d1 \gset
commit;
select test.eq('a draft diary entry unlocks nothing', (select count(*) from public.unlocked_collectibles where relationship_id = :'rel2'), 0::bigint);
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'o2', true);
update public.daily_posts set status = 'published' where id = :'d1';
commit;
select test.eq('publishing the first entry unlocks the Polaroid camera', (select count(*) from public.unlocked_collectibles where relationship_id = :'rel2' and collectible_id = 'polaroid_camera'), 1::bigint);
select test.eq('...sourced from that very post', (select source_event_id = :'d1'::uuid from public.unlocked_collectibles where relationship_id = :'rel2' and collectible_id = 'polaroid_camera'), true);
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'p2', true);
insert into public.daily_posts (relationship_id, author_id, content, status) values (:'rel2', :'p2', 'second', 'published');
commit;
select test.eq('a second shared entry does not award it again', (select count(*) from public.unlocked_collectibles where relationship_id = :'rel2' and collectible_id = 'polaroid_camera'), 1::bigint);
select test.eq('each person was told once', (select count(*) from public.notifications where notification_type = 'collectible' and related_entity_id = (select id from public.unlocked_collectibles where relationship_id = :'rel2' and collectible_id = 'polaroid_camera')), 2::bigint);

-- a reply that is still a draft is not an event; sealing it is
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'p2', true);
insert into public.replies (relationship_id, author_id, post_id, content, publication_status) values (:'rel2', :'p2', :'d1', 'a private draft', 'draft') returning id as rp1 \gset
commit;
select test.eq('a draft reply unlocks no mailbox', (select count(*) from public.unlocked_collectibles where relationship_id = :'rel2' and collectible_id = 'little_mailbox'), 0::bigint);
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'p2', true);
update public.replies set publication_status = 'published' where id = :'rp1';
commit;
select test.eq('sealing the reply unlocks the little mailbox', (select count(*) from public.unlocked_collectibles where relationship_id = :'rel2' and collectible_id = 'little_mailbox'), 1::bigint);

-- a wish alone is not enough; a fulfilled wish is
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'p2', true);
insert into public.wishes (relationship_id, author_id, content) values (:'rel2', :'p2', 'a sample wish') returning id as w2 \gset
commit;
select test.eq('making a wish unlocks nothing', (select count(*) from public.unlocked_collectibles where relationship_id = :'rel2' and collectible_id = 'golden_star'), 0::bigint);
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'o2', true);
update public.wishes set fulfilled_at = now() where id = :'w2';
commit;
select test.eq('fulfilling it unlocks the golden star', (select count(*) from public.unlocked_collectibles where relationship_id = :'rel2' and collectible_id = 'golden_star'), 1::bigint);
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'o2', true);
update public.wishes set fulfilled_at = null where id = :'w2';
update public.wishes set fulfilled_at = now() where id = :'w2';
commit;
select test.eq('undoing and redoing it never duplicates the star', (select count(*) from public.unlocked_collectibles where relationship_id = :'rel2' and collectible_id = 'golden_star'), 1::bigint);

-- stargazing: an invitation alone is not enough
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'o2', true);
select public.invite_to_sky() as inv \gset
commit;
select test.eq('an invitation alone unlocks no moon', (select count(*) from public.unlocked_collectibles where relationship_id = :'rel2' and collectible_id = 'moon_decoration'), 0::bigint);
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'p2', true);
select public.respond_to_sky(:'inv', true) as sess \gset
select public.join_sky_session(:'sess');
commit;
select test.eq('one person arriving alone unlocks no moon', (select count(*) from public.unlocked_collectibles where relationship_id = :'rel2' and collectible_id = 'moon_decoration'), 0::bigint);
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'o2', true);
select public.join_sky_session(:'sess');
commit;
select test.eq('both being there unlocks the moon decoration', (select count(*) from public.unlocked_collectibles where relationship_id = :'rel2' and collectible_id = 'moon_decoration'), 1::bigint);

-- restoration completes only when both have submitted
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'o2', true);
insert into public.memory_restorations (relationship_id, creator_id, title, static_photo_src) values (:'rel2', :'o2', 'A sample restoration', '/photos/sample.jpg') returning id as r2 \gset
insert into public.restoration_questions (restoration_id, question_text, display_order) values (:'r2', 'Q?', 1) returning id as rq2 \gset
select public.open_restoration(:'r2');
insert into public.restoration_answers (restoration_id, question_id, answer_text) values (:'r2', :'rq2', 'mine');
select public.submit_perspective(:'r2');
commit;
select test.eq('one perspective alone unlocks no framed photograph', (select count(*) from public.unlocked_collectibles where relationship_id = :'rel2' and collectible_id = 'framed_photograph'), 0::bigint);
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'p2', true);
insert into public.restoration_answers (restoration_id, question_id, answer_text) values (:'r2', :'rq2', 'theirs');
select public.submit_perspective(:'r2');
commit;
select test.eq('both perspectives unlock the framed photograph', (select count(*) from public.unlocked_collectibles where relationship_id = :'rel2' and collectible_id = 'framed_photograph'), 1::bigint);

-- reunion: manual, validated, idempotent
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'o2', true);
select test.refused('a reunion in the future is refused', $f$select public.confirm_reunion(((now() at time zone 'Asia/Kolkata')::date + 1))$f$);
select test.refused('a reunion before the relationship began is refused', $f$select public.confirm_reunion(date '2024-12-31')$f$);
select test.refused('a null date is refused', $f$select public.confirm_reunion(null)$f$);
select test.eq('confirming a real day records it', public.confirm_reunion(date '2025-02-14'), true);
select test.eq('confirming the same day again changes nothing', public.confirm_reunion(date '2025-02-14'), false);
commit;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'p2', true);
select test.eq('the other person confirming the same day also changes nothing', public.confirm_reunion(date '2025-02-14'), false);
select test.eq('a different day is recorded too', public.confirm_reunion(date '2025-03-01'), true);
commit;
select test.eq('only one suitcase exists however many reunions', (select count(*) from public.unlocked_collectibles where relationship_id = :'rel2' and collectible_id = 'travel_suitcase'), 1::bigint);
select test.eq('two reunions are recorded', (select count(*) from public.reunions where relationship_id = :'rel2'), 2::bigint);
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'stranger', true);
select test.refused('a stranger cannot confirm a reunion', $f$select public.confirm_reunion(date '2025-02-14')$f$);
commit;

-- anniversary + monthsary through the member sync and the service job
select test.eq('rel2 has no golden heart yet', (select count(*) from public.unlocked_collectibles where relationship_id = :'rel2' and collectible_id = 'golden_heart'), 0::bigint);
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'o2', true);
select public.sync_collectibles();
commit;
select test.eq('after a first anniversary has passed, a visit unlocks the golden heart', (select count(*) from public.unlocked_collectibles where relationship_id = :'rel2' and collectible_id = 'golden_heart'), 1::bigint);
select public.release_due_letters();
select public.release_due_letters();
select test.eq('the nightly job is idempotent too', (select count(*) from public.unlocked_collectibles where relationship_id = :'rel2' and collectible_id = 'golden_heart'), 1::bigint);
select test.eq('rel2 never got a monthsary keepsake (no letter has opened)', (select count(*) from public.unlocked_collectibles where relationship_id = :'rel2' and collectible_id = 'matching_outfit'), 0::bigint);
select test.eq('no keepsake of rel2 leaked into rel1 or the reverse', (select count(*) from public.unlocked_collectibles where relationship_id = :'rel2' and source_event_id in (select id from public.daily_posts where relationship_id = :'rel')), 0::bigint);
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'owner', true);
select test.eq('Saihaj in the first relationship cannot see the second''s keepsakes', (select count(*) from public.unlocked_collectibles where relationship_id = :'rel2'), 0::bigint);
commit;
update public.notification_preferences set collectibles_enabled = false where user_id = :'o2';
delete from public.notifications where recipient_id = :'o2' and notification_type = 'collectible';
delete from public.unlocked_collectibles where relationship_id = :'rel2' and collectible_id = 'golden_heart';
select public.release_due_letters();
select test.eq('it is unlocked again for both, but Saihaj2 (switched off) gets no notification',
  (select count(*) from public.notifications where recipient_id = :'o2' and notification_type = 'collectible'), 0::bigint);
select test.eq('...while the other person still does', (select count(*) from public.notifications where recipient_id = :'p2' and notification_type = 'collectible' and message like 'Golden heart%'), 1::bigint);
update public.notification_preferences set collectibles_enabled = true where user_id = :'o2';

-- ===== Character profiles =====================================================
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'o2', true);
insert into public.character_profiles (user_id, relationship_id, outfit, accessories, held_item, expression, background)
  values (:'o2', :'rel2', 'hoodie', array['scarf', 'glasses'], 'book', 'shy', 'dawn');
select test.eq('Saihaj''s base character is the warm brown bear', (select base_character from public.character_profiles where user_id = :'o2'), 'brown_bear');
select test.refused('he cannot choose a base character', format($f$insert into public.character_profiles (user_id, relationship_id, base_character) values (%L, %L, 'cream_bear')$f$, :'p2', :'rel2'));
select test.refused('he cannot create a profile for her', format($f$insert into public.character_profiles (user_id, relationship_id) values (%L, %L)$f$, :'p2', :'rel2'));
select test.refused('he cannot create a second profile for himself', format($f$insert into public.character_profiles (user_id, relationship_id) values (%L, %L)$f$, :'o2', :'rel2'));
select test.refused('he cannot change his base character later', $f$update public.character_profiles set base_character = 'cream_bear'$f$);
select test.refused('he cannot move his profile to another person', format($f$update public.character_profiles set user_id = %L$f$, :'p2'));
select test.refused('an unknown outfit is refused', $f$update public.character_profiles set outfit = 'spacesuit'$f$);
select test.refused('an unknown accessory is refused', $f$update public.character_profiles set accessories = array['scarf', 'crown']$f$);
select test.refused('more than three accessories are refused', $f$update public.character_profiles set accessories = array['scarf', 'glasses', 'bow', 'beanie']$f$);
select test.refused('a repeated accessory is refused', $f$update public.character_profiles set accessories = array['scarf', 'scarf']$f$);
select test.refused('an unknown expression is refused', $f$update public.character_profiles set expression = 'angry'$f$);
select test.refused('an unknown background is refused', $f$update public.character_profiles set background = 'volcano'$f$);
select test.refused('an unknown held item is refused', $f$update public.character_profiles set held_item = 'sword'$f$);
update public.character_profiles set outfit = 'sweater', expression = 'loving' where user_id = :'o2';
select test.eq('he can change his own look', (select outfit || '/' || expression from public.character_profiles where user_id = :'o2'), 'sweater/loving');
commit;

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'p2', true);
insert into public.character_profiles (user_id, relationship_id) values (:'p2', :'rel2');
select test.eq('Dumbo''s base character is the soft cream bear', (select base_character from public.character_profiles where user_id = :'p2'), 'cream_bear');
select test.eq('she sees both characters (the same appearances on every device)', (select count(*) from public.character_profiles), 2::bigint);
update public.character_profiles set outfit = 'pyjamas' where user_id = :'o2';
select test.eq('she cannot change HIS character (the update touches nothing)', (select outfit from public.character_profiles where user_id = :'o2'), 'sweater');
select test.refused('...nor delete it (nobody can delete a character through the API)', format($f$delete from public.character_profiles where user_id = %L$f$, :'o2'));
commit;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'owner', true);
select test.eq('another relationship sees none of these characters', (select count(*) from public.character_profiles where relationship_id = :'rel2'), 0::bigint);
commit;

-- Wearing a keepsake item requires the keepsake to be unlocked
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'owner', true);
insert into public.character_profiles (user_id, relationship_id) values (:'owner', :'rel');
select test.refused('he cannot wear the matching outfit before it is unlocked', $f$update public.character_profiles set outfit = 'matching'$f$)
  where not exists (select 1 from public.unlocked_collectibles where relationship_id = (select relationship_id from public.character_profiles limit 1) and collectible_id = 'matching_outfit');
select test.refused('he cannot hold the suitcase before the reunion keepsake exists', $f$update public.character_profiles set held_item = 'suitcase'$f$);
select test.refused('he cannot wear the heart pin before the first anniversary', $f$update public.character_profiles set accessories = array['heart_pin']$f$);
select test.refused('he cannot sneak a locked item in at creation either', format($f$insert into public.character_profiles (user_id, relationship_id, held_item) values (%L, %L, 'suitcase')$f$, :'partner', :'rel'));
update public.character_profiles set held_item = 'camera';
select test.eq('he can hold the Polaroid camera, which his relationship has unlocked', (select held_item from public.character_profiles where user_id = :'owner'), 'camera');
commit;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'o2', true);
update public.character_profiles set held_item = 'suitcase', accessories = array['heart_pin', 'scarf'];
select test.eq('in the second relationship both unlocked items can be worn', (select held_item from public.character_profiles where user_id = :'o2'), 'suitcase');
commit;

-- ===== The shared room ==========================================================
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'o2', true);
select test.eq('no room row yet', (select count(*) from public.room_layouts), 0::bigint);
select test.refused('he cannot write the room table directly', format($f$insert into public.room_layouts (relationship_id, layout) values (%L, '[]')$f$, :'rel2'));
select test.refused('a non-array layout is refused', $f$select public.save_room_layout(0, '{"item":"sofa"}'::jsonb)$f$);
select test.refused('an unknown item is refused', $f$select public.save_room_layout(0, '[{"item":"swimming_pool","x":10,"y":10}]'::jsonb)$f$);
select test.refused('a position outside the room is refused', $f$select public.save_room_layout(0, '[{"item":"sofa","x":101,"y":10}]'::jsonb)$f$);
select test.refused('a negative position is refused', $f$select public.save_room_layout(0, '[{"item":"sofa","x":-1,"y":10}]'::jsonb)$f$);
select test.refused('an item placed twice is refused', $f$select public.save_room_layout(0, '[{"item":"sofa","x":10,"y":10},{"item":"sofa","x":20,"y":20}]'::jsonb)$f$);
select test.refused('extra fields are refused (nothing odd is stored)', $f$select public.save_room_layout(0, '[{"item":"sofa","x":10,"y":10,"script":"x"}]'::jsonb)$f$);
select test.refused('text coordinates are refused', $f$select public.save_room_layout(0, '[{"item":"sofa","x":"10","y":10}]'::jsonb)$f$);
select test.refused('more than 24 items are refused', $f$select public.save_room_layout(0, (select jsonb_agg(jsonb_build_object('item', 'item' || i, 'x', 1, 'y', 1)) from generate_series(1, 25) i))$f$);
select test.eq('a valid layout with furniture and an unlocked keepsake is saved', public.save_room_layout(0, '[{"item":"sofa","x":30,"y":70},{"item":"golden_star","x":50,"y":20}]'::jsonb), 1);
select test.refused('saving with a stale version is refused (never silently overwrites)', $f$select public.save_room_layout(0, '[{"item":"sofa","x":1,"y":1}]'::jsonb)$f$);
commit;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'p2', true);
select test.eq('she sees the very same room', (select jsonb_array_length(layout) from public.room_layouts), 2);
select test.eq('at the version she should edit from', (select version from public.room_layouts), 1);
select test.eq('and can rearrange it from that version', public.save_room_layout(1, '[{"item":"sofa","x":60,"y":70}]'::jsonb), 2);
commit;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'owner', true);
select test.refused('a keepsake that is not unlocked cannot be placed (golden heart in rel1)', $f$select public.save_room_layout(0, '[{"item":"golden_heart","x":10,"y":10}]'::jsonb)$f$);
select test.refused('...nor one that is not a room item (matching outfit)', $f$select public.save_room_layout(0, '[{"item":"matching_outfit","x":10,"y":10}]'::jsonb)$f$);
select test.eq('rel1 can place what it unlocked', public.save_room_layout(0, '[{"item":"moon_decoration","x":10,"y":10}]'::jsonb), 1);
commit;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'stranger', true);
select test.refused('a stranger cannot save a room', $f$select public.save_room_layout(0, '[]'::jsonb)$f$);
commit;
select test.eq('the two rooms are independent', (select count(*) from public.room_layouts), 2::bigint);
