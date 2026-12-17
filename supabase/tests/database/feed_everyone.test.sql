begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Radu follows Ana. Bogdan is a stranger to him; Cezar is blocked by Radu.
insert into auth.users (id, email, raw_user_meta_data) values
  ('96000000-0000-0000-0000-000000000001', 'feed-ana@test.local', '{"display_name": "Ana"}'),
  ('96000000-0000-0000-0000-000000000002', 'feed-radu@test.local', '{"display_name": "Radu"}'),
  ('96000000-0000-0000-0000-000000000003', 'feed-bogdan@test.local', '{"display_name": "Bogdan"}'),
  ('96000000-0000-0000-0000-000000000004', 'feed-cezar@test.local', '{"display_name": "Cezar"}'),
  ('96000000-0000-0000-0000-000000000005', 'feed-dana@test.local', '{"display_name": "Dana"}');
update public.profiles set author_enabled = true where id = '96000000-0000-0000-0000-000000000003';
insert into public.follows (follower_id, followed_id) values
  ('96000000-0000-0000-0000-000000000002', '96000000-0000-0000-0000-000000000001'),
  ('96000000-0000-0000-0000-000000000005', '96000000-0000-0000-0000-000000000003');
insert into public.blocks (blocker_id, blocked_id) values
  ('96000000-0000-0000-0000-000000000002', '96000000-0000-0000-0000-000000000004');

insert into public.works (id, title, owner_id, source, visibility, is_published) values
  ('97000000-0000-0000-0000-000000000001', 'Public', '96000000-0000-0000-0000-000000000003', 'author', 'public', false),
  ('97000000-0000-0000-0000-000000000002', 'Secret', '96000000-0000-0000-0000-000000000003', 'author', 'private', false);

insert into public.contents (id, kind, account_id, work_id, created_at) values
  ('98000000-0000-0000-0000-000000000001', 'post', '96000000-0000-0000-0000-000000000001', null, now() - interval '6 hours'),
  ('98000000-0000-0000-0000-000000000002', 'post', '96000000-0000-0000-0000-000000000003', null, now() - interval '5 hours'),
  ('98000000-0000-0000-0000-000000000003', 'excerpt', '96000000-0000-0000-0000-000000000003', '97000000-0000-0000-0000-000000000001', now() - interval '4 hours'),
  ('98000000-0000-0000-0000-000000000004', 'excerpt', '96000000-0000-0000-0000-000000000003', '97000000-0000-0000-0000-000000000001', now() - interval '3 hours'),
  ('98000000-0000-0000-0000-000000000005', 'excerpt', '96000000-0000-0000-0000-000000000003', '97000000-0000-0000-0000-000000000002', now() - interval '2 hours'),
  ('98000000-0000-0000-0000-000000000006', 'post', '96000000-0000-0000-0000-000000000004', null, now() - interval '1 hour');
insert into public.posts (content_id, body) values
  ('98000000-0000-0000-0000-000000000001', 'Ana scrie'),
  ('98000000-0000-0000-0000-000000000002', 'Bogdan scrie'),
  ('98000000-0000-0000-0000-000000000006', 'Cezar scrie');
insert into public.excerpts (content_id, share_kind, source, audience) values
  ('98000000-0000-0000-0000-000000000003', 'excerpt', 'own_work', 'public'),
  ('98000000-0000-0000-0000-000000000004', 'excerpt', 'own_work', 'followers'),
  ('98000000-0000-0000-0000-000000000005', 'excerpt', 'own_work', 'public');
insert into public.text_versions (id, excerpt_id, body, sha256) values
  ('99000000-0000-0000-0000-000000000003', '98000000-0000-0000-0000-000000000003', '<p>Fragment public</p>', repeat('a', 64)),
  ('99000000-0000-0000-0000-000000000004', '98000000-0000-0000-0000-000000000004', '<p>Pentru urmăritori</p>', repeat('b', 64)),
  ('99000000-0000-0000-0000-000000000005', '98000000-0000-0000-0000-000000000005', '<p>Din carte privată</p>', repeat('c', 64));
update public.excerpts e set published_version_id = v.id from public.text_versions v where v.excerpt_id = e.content_id;

set local role authenticated;
set local request.jwt.claims to '{"sub": "96000000-0000-0000-0000-000000000002", "role": "authenticated"}';

-- Only this test's content (ids 98…) is checked; seeded content is ignored.
select is(
  (select array_agg(x ->> 'id') from public.feed_page() x where x ->> 'id' like '98000000-%'),
  array['98000000-0000-0000-0000-000000000001'], 'by default the feed keeps to followed accounts'
);
select is(
  (select array_agg(x ->> 'id') from public.feed_page(null, null, 50, 'following') x where x ->> 'id' like '98000000-%'),
  array['98000000-0000-0000-0000-000000000001'], 'following says the same'
);
select is(
  (select array_agg(x ->> 'id' order by x ->> 'id') from public.feed_page(null, null, 50, 'everyone') x where x ->> 'id' like '98000000-%'),
  array['98000000-0000-0000-0000-000000000001', '98000000-0000-0000-0000-000000000002', '98000000-0000-0000-0000-000000000003', '98000000-0000-0000-0000-000000000005'],
  'everyone adds strangers'' posts and public excerpts, also those shared from a private book, never followers-only or blocked content'
);
select is(
  (select count(*)::int from public.feed_page(null, null, 50, 'everyone') x where x is null or x = 'null'::jsonb),
  0, 'no empty cards'
);
-- An excerpt is shared from a manuscript, whose book is private: the people it is shared with still see it, in Home too.
set local request.jwt.claims to '{"sub": "96000000-0000-0000-0000-000000000005", "role": "authenticated"}';
select is(
  (select array_agg(x ->> 'id' order by x ->> 'id') from public.feed_page(null, null, 50, 'following') x where x ->> 'id' like '98000000-%'),
  array['98000000-0000-0000-0000-000000000002', '98000000-0000-0000-0000-000000000003', '98000000-0000-0000-0000-000000000004', '98000000-0000-0000-0000-000000000005'],
  'a follower sees the followed account''s posts and its excerpts, followers-only ones and those from a private book included'
);
set local request.jwt.claims to '{"sub": "96000000-0000-0000-0000-000000000002", "role": "authenticated"}';
select throws_ok($$ select * from public.feed_page(null, null, 20, 'trending') $$, '22023', null, 'an unknown scope is refused');

-- Pages continue from the last card, newest first.
select is(
  (select array_agg(x ->> 'id') from public.feed_page(now() - interval '4 hours', '98000000-0000-0000-0000-000000000003', 50, 'everyone') x
   where x ->> 'id' like '98000000-%'),
  array['98000000-0000-0000-0000-000000000002', '98000000-0000-0000-0000-000000000001'], 'the next page starts after the last card'
);

-- Discover narrows everyone's posts to what was typed: post text, excerpt text or the book's title.
select is(
  (select array_agg(x ->> 'id' order by x ->> 'id') from public.feed_page(null, null, 50, 'everyone', 'SCRIE') x where x ->> 'id' like '98000000-%'),
  array['98000000-0000-0000-0000-000000000001', '98000000-0000-0000-0000-000000000002'], 'a query matches post text, ignoring case'
);
select is(
  (select array_agg(x ->> 'id') from public.feed_page(null, null, 50, 'everyone', 'fragment') x where x ->> 'id' like '98000000-%'),
  array['98000000-0000-0000-0000-000000000003'], 'and published excerpt text, never followers-only excerpts'
);
select is(
  (select array_agg(x ->> 'id') from public.feed_page(null, null, 50, 'everyone', 'privată') x where x ->> 'id' like '98000000-%'),
  array['98000000-0000-0000-0000-000000000005'], 'an excerpt from a private book is found by its text'
);
select is(
  (select count(*)::int from public.feed_page(null, null, 50, 'everyone', '100%') x where x ->> 'id' like '98000000-%'),
  0, 'wildcards are matched literally'
);
select throws_ok($$ select * from public.feed_page(null, null, 20, 'everyone', 'a') $$, '22023', null, 'one letter is refused');

select * from finish();
rollback;
