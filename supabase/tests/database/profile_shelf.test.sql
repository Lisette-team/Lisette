begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Ana is an author, Radu a reader who follows no one, Fane follows Ana, Bia is a reader Ana does not know.
insert into auth.users (id, email, raw_user_meta_data) values
  ('71000000-0000-0000-0000-000000000001', 'shelf-ana@test.local', '{"display_name": "Ana"}'),
  ('71000000-0000-0000-0000-000000000002', 'shelf-radu@test.local', '{"display_name": "Radu"}'),
  ('71000000-0000-0000-0000-000000000003', 'shelf-fane@test.local', '{"display_name": "Fane"}');
update public.profiles set author_enabled = true where id = '71000000-0000-0000-0000-000000000001';
insert into public.follows (follower_id, followed_id) values
  ('71000000-0000-0000-0000-000000000003', '71000000-0000-0000-0000-000000000001');

-- Ana's works: a published book, a public project, a private project and a private published book.
insert into public.works (id, title, owner_id, source, visibility, is_published, created_at) values
  ('72000000-0000-0000-0000-000000000001', 'Carte apărută', '71000000-0000-0000-0000-000000000001', 'author', 'public', true, now() - interval '3 hours'),
  ('72000000-0000-0000-0000-000000000002', 'Proiect public', '71000000-0000-0000-0000-000000000001', 'author', 'public', false, now() - interval '2 hours'),
  ('72000000-0000-0000-0000-000000000003', 'Proiect secret', '71000000-0000-0000-0000-000000000001', 'author', 'private', false, now() - interval '1 hour'),
  ('72000000-0000-0000-0000-000000000004', 'Carte ascunsă', '71000000-0000-0000-0000-000000000001', 'author', 'private', true, now());
-- A catalogue book has no owner: it is nobody's shelf.
insert into public.works (id, title, source, visibility, is_published) values
  ('72000000-0000-0000-0000-000000000011', 'Din catalog', 'manual', 'public', true);

-- What Ana shared, newest first: a post, a public excerpt, a followers-only excerpt, a public synopsis,
-- a public beta-pages share, an excerpt never published, and a post by Radu.
insert into public.contents (id, kind, account_id, work_id, created_at) values
  ('73000000-0000-0000-0000-000000000001', 'post', '71000000-0000-0000-0000-000000000001', null, now() - interval '6 hours'),
  ('73000000-0000-0000-0000-000000000002', 'excerpt', '71000000-0000-0000-0000-000000000001', '72000000-0000-0000-0000-000000000002', now() - interval '5 hours'),
  ('73000000-0000-0000-0000-000000000003', 'excerpt', '71000000-0000-0000-0000-000000000001', '72000000-0000-0000-0000-000000000002', now() - interval '4 hours'),
  ('73000000-0000-0000-0000-000000000004', 'excerpt', '71000000-0000-0000-0000-000000000001', '72000000-0000-0000-0000-000000000002', now() - interval '3 hours'),
  ('73000000-0000-0000-0000-000000000005', 'excerpt', '71000000-0000-0000-0000-000000000001', '72000000-0000-0000-0000-000000000002', now() - interval '2 hours'),
  ('73000000-0000-0000-0000-000000000006', 'excerpt', '71000000-0000-0000-0000-000000000001', '72000000-0000-0000-0000-000000000002', now() - interval '1 hour'),
  ('73000000-0000-0000-0000-000000000007', 'post', '71000000-0000-0000-0000-000000000002', null, now());
insert into public.posts (content_id, body) values
  ('73000000-0000-0000-0000-000000000001', 'Postarea Anei'),
  ('73000000-0000-0000-0000-000000000007', 'Postarea lui Radu');
insert into public.excerpts (content_id, share_kind, source, audience) values
  ('73000000-0000-0000-0000-000000000002', 'excerpt', 'own_work', 'public'),
  ('73000000-0000-0000-0000-000000000003', 'excerpt', 'own_work', 'followers'),
  ('73000000-0000-0000-0000-000000000004', 'synopsis', 'own_work', 'public'),
  ('73000000-0000-0000-0000-000000000005', 'beta_pages', 'own_work', 'public'),
  ('73000000-0000-0000-0000-000000000006', 'excerpt', 'own_work', 'public');
insert into public.text_versions (id, excerpt_id, body, sha256) values
  ('74000000-0000-0000-0000-000000000002', '73000000-0000-0000-0000-000000000002', '<p>Fragment public</p>', repeat('a', 64)),
  ('74000000-0000-0000-0000-000000000003', '73000000-0000-0000-0000-000000000003', '<p>Fragment pentru urmăritori</p>', repeat('b', 64)),
  ('74000000-0000-0000-0000-000000000004', '73000000-0000-0000-0000-000000000004', '<p>Sinopsis</p>', repeat('c', 64)),
  ('74000000-0000-0000-0000-000000000005', '73000000-0000-0000-0000-000000000005', '<p>Pagini</p>', repeat('d', 64));
update public.excerpts e set published_version_id = v.id from public.text_versions v where v.excerpt_id = e.content_id;

set local role authenticated;

-- The shelf and Work in progress: a visitor sees only the projects the author made public.
set local request.jwt.claims to '{"sub": "71000000-0000-0000-0000-000000000002", "role": "authenticated"}';
select is(
  (select array_agg(w ->> 'title' order by w ->> 'title') from jsonb_array_elements(public.profile_works('71000000-0000-0000-0000-000000000001')) w),
  array['Carte apărută', 'Proiect public'], 'a visitor sees only the works whose page is public'
);
select is(
  (select jsonb_agg(w -> 'isPublished' order by w ->> 'title') from jsonb_array_elements(public.profile_works('71000000-0000-0000-0000-000000000001')) w),
  '[true, false]'::jsonb, 'each work says whether it is published, so the page can split shelf from Work in progress'
);
select is(
  (select array_agg(w ->> 'title' order by w ->> 'title') from jsonb_array_elements(public.profile_works('71000000-0000-0000-0000-000000000002')) w),
  null, 'a reader has no works'
);

-- The author sees their private works too, marked as private.
set local request.jwt.claims to '{"sub": "71000000-0000-0000-0000-000000000001", "role": "authenticated"}';
select is(
  (select array_agg(w ->> 'title' order by w ->> 'title') from jsonb_array_elements(public.profile_works('71000000-0000-0000-0000-000000000001')) w),
  array['Carte apărută', 'Carte ascunsă', 'Proiect public', 'Proiect secret'], 'the author sees all their own works'
);
select is(
  (select w ->> 'visibility' from jsonb_array_elements(public.profile_works('71000000-0000-0000-0000-000000000001')) w where w ->> 'title' = 'Proiect secret'),
  'private', 'a private work is marked private for its author'
);
select is(
  (select array_agg(w ->> 'title') from jsonb_array_elements(public.profile_works('71000000-0000-0000-0000-000000000001')) w),
  array['Carte ascunsă', 'Proiect secret', 'Proiect public', 'Carte apărută'], 'works come newest first'
);

-- Spine colours: only the owner, only the seven colours, and null goes back to the automatic one.
select lives_ok(
  $$ select public.set_work_spine_color('72000000-0000-0000-0000-000000000001', 3::smallint) $$,
  'the owner picks a spine colour'
);
select is(
  (select w -> 'spineColor' from jsonb_array_elements(public.profile_works('71000000-0000-0000-0000-000000000001')) w where w ->> 'title' = 'Carte apărută'),
  '3'::jsonb, 'the chosen colour is on the work'
);
select throws_ok(
  $$ select public.set_work_spine_color('72000000-0000-0000-0000-000000000001', 7::smallint) $$,
  '23514', null, 'there are only seven spine colours'
);
select lives_ok(
  $$ select public.set_work_spine_color('72000000-0000-0000-0000-000000000001', null) $$,
  'the owner goes back to the automatic colour'
);
select is(
  (select w -> 'spineColor' from jsonb_array_elements(public.profile_works('71000000-0000-0000-0000-000000000001')) w where w ->> 'title' = 'Carte apărută'),
  'null'::jsonb, 'no colour chosen means automatic'
);
select throws_ok(
  $$ select public.set_work_spine_color('72000000-0000-0000-0000-000000000011', 2::smallint) $$,
  'P0002', null, 'nobody colours a catalogue book'
);
set local request.jwt.claims to '{"sub": "71000000-0000-0000-0000-000000000002", "role": "authenticated"}';
select throws_ok(
  $$ select public.set_work_spine_color('72000000-0000-0000-0000-000000000001', 2::smallint) $$,
  'P0002', null, 'another account cannot colour someone else''s book'
);

-- What the author shared, in one list that can be filtered by kind.
select is(
  (select array_agg(s ->> 'id') from public.profile_shares('71000000-0000-0000-0000-000000000001') s),
  array['73000000-0000-0000-0000-000000000005', '73000000-0000-0000-0000-000000000004', '73000000-0000-0000-0000-000000000002', '73000000-0000-0000-0000-000000000001'],
  'a stranger sees posts and the public shares, newest first, without the followers-only or unpublished ones'
);
select is(
  (select array_agg(s ->> 'id') from public.profile_shares('71000000-0000-0000-0000-000000000001', 'post') s),
  array['73000000-0000-0000-0000-000000000001'], 'the post filter keeps posts only, and only that account''s'
);
select is(
  (select array_agg(s ->> 'id') from public.profile_shares('71000000-0000-0000-0000-000000000001', 'excerpt') s),
  array['73000000-0000-0000-0000-000000000002'], 'the excerpt filter keeps excerpts only'
);
select is(
  (select array_agg(s ->> 'id') from public.profile_shares('71000000-0000-0000-0000-000000000001', 'synopsis') s),
  array['73000000-0000-0000-0000-000000000004'], 'the synopsis filter keeps synopses only'
);
select is(
  (select array_agg(s ->> 'id') from public.profile_shares('71000000-0000-0000-0000-000000000001', 'beta_pages') s),
  array['73000000-0000-0000-0000-000000000005'], 'the pages filter keeps shared pages only'
);
select is(
  (select array_agg(s ->> 'id') from public.profile_shares('71000000-0000-0000-0000-000000000001', page_size => 2) s),
  array['73000000-0000-0000-0000-000000000005', '73000000-0000-0000-0000-000000000004'], 'the list is paginated'
);
select is(
  (select array_agg(s ->> 'id') from public.profile_shares('71000000-0000-0000-0000-000000000001',
     before_at => (select created_at from public.contents where id = '73000000-0000-0000-0000-000000000004'),
     before_id => '73000000-0000-0000-0000-000000000004') s),
  array['73000000-0000-0000-0000-000000000002', '73000000-0000-0000-0000-000000000001'], 'the next page continues after the last card'
);
select throws_ok(
  $$ select * from public.profile_shares('71000000-0000-0000-0000-000000000001', 'reshare') $$,
  '22023', null, 'an unknown kind is refused, not silently an empty list'
);

-- A follower also sees the followers-only excerpt.
set local request.jwt.claims to '{"sub": "71000000-0000-0000-0000-000000000003", "role": "authenticated"}';
select ok(
  exists(select 1 from public.profile_shares('71000000-0000-0000-0000-000000000001') s where s ->> 'id' = '73000000-0000-0000-0000-000000000003'),
  'a follower sees the followers-only excerpt'
);

-- A block hides the shelf in both directions.
set local request.jwt.claims to '{"sub": "71000000-0000-0000-0000-000000000002", "role": "authenticated"}';
select public.set_block('71000000-0000-0000-0000-000000000001', true);
select is(
  jsonb_array_length(public.profile_works('71000000-0000-0000-0000-000000000001')), 0, 'a blocked account has no shelf to show'
);

select * from finish();
rollback;
