begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- A is an author with two works (W1, W2), one version each and a phone. B is another person.
-- P is an approved publisher; Q is pending.
insert into auth.users (id, email, raw_user_meta_data) values
  ('66666666-6666-6666-6666-666666666666', 'a@test.local', '{"display_name": "Ana"}'),
  ('77777777-7777-7777-7777-777777777777', 'b@test.local', '{"display_name": "Bogdan"}'),
  ('88888888-8888-8888-8888-888888888888', 'p@test.local',
   '{"display_name": "Editura P", "account_kind": "publisher", "publisher_kind": "publishing_house"}'),
  ('99999999-9999-9999-9999-999999999999', 'q@test.local',
   '{"display_name": "Revista Q", "account_kind": "publisher", "publisher_kind": "literary_magazine"}');
update public.profiles set author_enabled = true where id = '66666666-6666-6666-6666-666666666666';
update public.private_contacts set phone = '+40712345678' where user_id = '66666666-6666-6666-6666-666666666666';
update public.publishers set approval_status = 'approved' where id = '88888888-8888-8888-8888-888888888888';
insert into public.works (id, title, owner_id, source) values
  ('a1a1a1a1-0000-0000-0000-000000000001', 'Prima operă', '66666666-6666-6666-6666-666666666666', 'author'),
  ('a1a1a1a1-0000-0000-0000-000000000002', 'A doua operă', '66666666-6666-6666-6666-666666666666', 'author');
insert into public.manuscript_versions (id, work_id, storage_path, sha256, byte_size, page_count) values
  ('b1b1b1b1-0000-0000-0000-000000000001', 'a1a1a1a1-0000-0000-0000-000000000001', 'a/w1/v1.pdf', repeat('ab', 32), 1024, 3),
  ('b1b1b1b1-0000-0000-0000-000000000002', 'a1a1a1a1-0000-0000-0000-000000000002', 'a/w2/v1.pdf', repeat('cd', 32), 1024, 3);
insert into storage.objects (bucket_id, name) values
  ('manuscripts', '66666666-6666-6666-6666-666666666666/materials/synopsis.pdf'),
  ('manuscripts', '77777777-7777-7777-7777-777777777777/materials/other.pdf');
-- C1 needs a synopsis and a poetry genre; C2 needs only the manuscript; C3 is closed; C4 cancelled; CQ is Q's.
insert into public.calls (id, publisher_id, title, opens_at, closes_at, accepted_languages, req_synopsis, req_genre,
  published_at, cancelled_at) values
  ('c1c1c1c1-0000-0000-0000-000000000001', '88888888-8888-8888-8888-888888888888', 'Poezie', now() - interval '1 day',
   null, '{ro}', true, true, now(), null),
  ('c1c1c1c1-0000-0000-0000-000000000002', '88888888-8888-8888-8888-888888888888', 'Permanent', now() - interval '1 day',
   null, '{ro}', false, false, now(), null),
  ('c1c1c1c1-0000-0000-0000-000000000003', '88888888-8888-8888-8888-888888888888', 'Închis', now() - interval '9 days',
   now() - interval '1 day', '{ro}', false, false, now(), null),
  ('c1c1c1c1-0000-0000-0000-000000000004', '88888888-8888-8888-8888-888888888888', 'Anulat', now() - interval '1 day',
   null, '{ro}', false, false, now(), now()),
  ('c1c1c1c1-0000-0000-0000-000000000009', '99999999-9999-9999-9999-999999999999', 'Revista', now() - interval '1 day',
   null, '{ro}', false, false, now(), null);
insert into public.call_genres (call_id, genre_id)
select 'c1c1c1c1-0000-0000-0000-000000000001', id from public.genres where code = 'poetry';


update public.profiles set pen_name='Luna' where display_name='Ana';
update public.calls set announcement='{"kind":"contest","author":["penName","email"],"works":[{"creation":"poezie","maximum":"2"}],"conditions":{}}'
 where title='Permanent';
set local role authenticated;
set local request.jwt.claims to '{"sub":"66666666-6666-6666-6666-666666666666","role":"authenticated"}';
select throws_ok($$ select public.send_literary_entry('c1c1c1c1-0000-0000-0000-000000000002',
 '[{"version":"b1b1b1b1-0000-0000-0000-000000000001","creation":"poezie"},{"version":"b1b1b1b1-0000-0000-0000-000000000002","creation":"roman"}]','{}',true,gen_random_uuid()) $$,
 'P0001','invalid_creation','a bad second work rolls the first one back');
select is((select count(*) from public.submissions),0::bigint,'no partial submission');
select set_config('test.entry',public.send_literary_entry('c1c1c1c1-0000-0000-0000-000000000002',
 '[{"version":"b1b1b1b1-0000-0000-0000-000000000001","creation":"poezie"},{"version":"b1b1b1b1-0000-0000-0000-000000000002","creation":"poezie"}]',
 '{}',true,gen_random_uuid())::text,true);
select throws_ok($$ select public.send_literary_entry('c1c1c1c1-0000-0000-0000-000000000002',
 '[{"version":"b1b1b1b1-0000-0000-0000-000000000001","creation":"poezie"}]','{}',true,gen_random_uuid()) $$,
 'P0001','already_entered','a second entry cannot replace the first');
set local request.jwt.claims to '{"sub":"88888888-8888-8888-8888-888888888888","role":"authenticated"}';
select is(jsonb_array_length(public.literary_entries()->0->'works'),2,'publisher receives the works together');
select is(public.literary_entries()->0->'identity','{"penName":"Luna","email":"a@test.local"}'::jsonb,'pen name and requested contact are returned without a profile link');
select is((select count(*) from public.submissions),0::bigint,'child rows cannot reveal the author to the publication');
select * from finish();
rollback;
