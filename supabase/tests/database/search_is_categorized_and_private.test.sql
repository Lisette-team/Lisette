begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Ana Lunar is an author, Radu Lunar a reader, Luna Hidden a reader who hid from search,
-- Fane follows Ana, Bogdan Lunar an author Radu blocked, Editura Lunară an approved publication and
-- Lunar Pending one still waiting for approval.
insert into auth.users (id, email, raw_user_meta_data) values
  ('91000000-0000-0000-0000-000000000001', 'search-ana@test.local', '{"display_name": "Ana Lunar"}'),
  ('91000000-0000-0000-0000-000000000002', 'search-radu@test.local', '{"display_name": "Radu Lunar"}'),
  ('91000000-0000-0000-0000-000000000003', 'search-luna@test.local', '{"display_name": "Luna Hidden"}'),
  ('91000000-0000-0000-0000-000000000004', 'search-fane@test.local', '{"display_name": "Fane"}'),
  ('91000000-0000-0000-0000-000000000005', 'search-bogdan@test.local', '{"display_name": "Bogdan Lunar"}'),
  ('91000000-0000-0000-0000-000000000006', 'search-editura@test.local',
   '{"display_name": "Editura Lunară", "account_kind": "publisher", "publisher_kind": "publishing_house"}'),
  ('91000000-0000-0000-0000-000000000007', 'search-pending@test.local',
   '{"display_name": "Lunar Pending", "account_kind": "publisher", "publisher_kind": "literary_magazine"}');
update public.profiles set author_enabled = true where id in
  ('91000000-0000-0000-0000-000000000001', '91000000-0000-0000-0000-000000000005');
update public.profiles set hidden_from_search = true where id = '91000000-0000-0000-0000-000000000003';
update public.publishers set name = 'Editura Lunară', approval_status = 'approved' where id = '91000000-0000-0000-0000-000000000006';
update public.publishers set name = 'Lunar Pending' where id = '91000000-0000-0000-0000-000000000007';
insert into public.follows (follower_id, followed_id) values
  ('91000000-0000-0000-0000-000000000004', '91000000-0000-0000-0000-000000000001');

-- Ana's works: a public unpublished project, a private one; Bogdan's public book; a catalogue book.
insert into public.works (id, title, owner_id, source, visibility, is_published) values
  ('92000000-0000-0000-0000-000000000001', 'Ziua lunară', '91000000-0000-0000-0000-000000000001', 'author', 'public', false),
  ('92000000-0000-0000-0000-000000000002', 'Lunar secret', '91000000-0000-0000-0000-000000000001', 'author', 'private', false),
  ('92000000-0000-0000-0000-000000000003', 'Lunar de Bogdan', '91000000-0000-0000-0000-000000000005', 'author', 'public', true);
insert into public.works (id, title, author_names, source, visibility, is_published) values
  ('92000000-0000-0000-0000-000000000011', 'Peisaj lunar', array['Autor Clasic'], 'manual', 'public', true);

-- Ana's excerpts on the public project: public, followers-only, never published; one on the private project.
insert into public.contents (id, kind, account_id, work_id) values
  ('93000000-0000-0000-0000-000000000001', 'excerpt', '91000000-0000-0000-0000-000000000001', '92000000-0000-0000-0000-000000000001'),
  ('93000000-0000-0000-0000-000000000002', 'excerpt', '91000000-0000-0000-0000-000000000001', '92000000-0000-0000-0000-000000000001'),
  ('93000000-0000-0000-0000-000000000003', 'excerpt', '91000000-0000-0000-0000-000000000001', '92000000-0000-0000-0000-000000000001'),
  ('93000000-0000-0000-0000-000000000004', 'excerpt', '91000000-0000-0000-0000-000000000001', '92000000-0000-0000-0000-000000000002');
insert into public.excerpts (content_id, share_kind, source, audience) values
  ('93000000-0000-0000-0000-000000000001', 'excerpt', 'own_work', 'public'),
  ('93000000-0000-0000-0000-000000000002', 'excerpt', 'own_work', 'followers'),
  ('93000000-0000-0000-0000-000000000003', 'excerpt', 'own_work', 'public'),
  ('93000000-0000-0000-0000-000000000004', 'excerpt', 'own_work', 'public');
insert into public.text_versions (id, excerpt_id, body, sha256) values
  ('94000000-0000-0000-0000-000000000001', '93000000-0000-0000-0000-000000000001', '<p>Marea strălucea sub o lumină de argint.</p>', repeat('a', 64)),
  ('94000000-0000-0000-0000-000000000002', '93000000-0000-0000-0000-000000000002', '<p>Doar pentru argint urmăritori.</p>', repeat('b', 64)),
  ('94000000-0000-0000-0000-000000000003', '93000000-0000-0000-0000-000000000003', '<p>Ciornă de argint.</p>', repeat('c', 64)),
  ('94000000-0000-0000-0000-000000000004', '93000000-0000-0000-0000-000000000004', '<p>Argint ascuns.</p>', repeat('d', 64));
update public.excerpts e set published_version_id = v.id from public.text_versions v
  where v.excerpt_id = e.content_id and e.content_id <> '93000000-0000-0000-0000-000000000003';

-- An open call from the approved publication.
insert into public.calls (id, publisher_id, title, opens_at, accepted_languages, published_at) values
  ('95000000-0000-0000-0000-000000000001', '91000000-0000-0000-0000-000000000006', 'Concurs lunar', now() - interval '1 day', array['ro'], now());

set local role authenticated;

-- Signed out: refused.
set local request.jwt.claims to '{"role": "anon"}';
select throws_ok($$ select * from public.search_catalogue('lunar') $$, '42501', null, 'signed-out search is denied');

set local request.jwt.claims to '{"sub": "91000000-0000-0000-0000-000000000004", "role": "authenticated"}';
select throws_ok($$ select * from public.search_catalogue('l') $$, '22023', null, 'a query needs at least two characters');
select throws_ok($$ select * from public.search_catalogue(repeat('a', 101)) $$, '22023', null, 'a query has at most 100 characters');
select throws_ok($$ select * from public.search_catalogue('lunar', array['secrets']) $$, '22023', null, 'an unknown category is refused');

-- Discover lists before anything is typed: an empty query browses authors, readers, publications and books only.
select is(
  (select array_agg(title order by title) from public.search_catalogue('', array['author'], 50, 0) where title like '%Lunar'),
  array['Ana Lunar', 'Bogdan Lunar'], 'an empty query lists the authors'
);
select is(
  (select array_agg(title order by title) from public.search_catalogue('', array['reader'], 50, 0) where title like '%Lunar' or title like 'Luna %'),
  array['Radu Lunar'], 'and the readers, except one hidden from search'
);
select is(
  (select array_agg(title order by title) from public.search_catalogue('', array['publisher'], 50, 0) where title like '%Lunar%'),
  array['Editura Lunară'], 'and the approved publications'
);
select is(
  (select count(*)::int from public.search_catalogue('', array['reader'], 50, 0) where id = '91000000-0000-0000-0000-000000000004'),
  0, 'the person is not listed among the accounts to find'
);
select throws_ok($$ select * from public.search_catalogue('', array['excerpt']) $$, '22023', null, 'excerpts and calls need a query');
select is(
  (select array_agg(title order by title) from public.search_catalogue('', array['work'], 50, 0) where title like '%unar%'),
  array['Lunar de Bogdan', 'Peisaj lunar', 'Ziua lunară'], 'and books are listed without one, public ones only'
);

-- Each result lands in its own category; matching ignores case and diacritics typed exactly.
select is(
  (select array_agg(title order by title) from public.search_catalogue('lunar', array['author'])),
  array['Ana Lunar', 'Bogdan Lunar'], 'authors are found by name'
);
select is(
  (select array_agg(title order by title) from public.search_catalogue('LUNAR', array['reader'])),
  array['Radu Lunar'], 'readers are found, except one hidden from search'
);
select is(
  (select array_agg(title order by title) from public.search_catalogue('lunară', array['publisher'])),
  array['Editura Lunară'], 'an approved publication is found; a pending one is not'
);
select is(
  (select array_agg(title order by title) from public.search_catalogue('lunar', array['work'])),
  array['Lunar de Bogdan', 'Peisaj lunar', 'Ziua lunară'], 'public works and catalogue books are found; private ones are not'
);
select is(
  (select array_agg(title order by title) from public.search_catalogue('clasic', array['work'])),
  array['Peisaj lunar'], 'a catalogue book is found by its author'
);
select is(
  (select array_agg(id order by id) from public.search_catalogue('argint', array['excerpt'])),
  array['93000000-0000-0000-0000-000000000001', '93000000-0000-0000-0000-000000000002']::uuid[],
  'a follower finds public and followers-only excerpts by their text, never drafts or private works'
);
select is(
  (select body from public.search_catalogue('argint', array['excerpt']) where id = '93000000-0000-0000-0000-000000000001'),
  'Marea strălucea sub o lumină de argint.', 'an excerpt result carries its plain text'
);
select is(
  (select array_agg(title) from public.search_catalogue('concurs lunar', array['call'])),
  array['Concurs lunar'], 'open calls are found'
);
select is(
  (select array_agg(distinct category order by category) from public.search_catalogue('lunar')),
  array['author', 'call', 'excerpt', 'publisher', 'reader', 'work'], 'with no categories named, every category is searched'
);

-- Radu does not follow Ana and blocked Bogdan.
set local request.jwt.claims to '{"sub": "91000000-0000-0000-0000-000000000002", "role": "authenticated"}';
select public.set_block('91000000-0000-0000-0000-000000000005', true);
select is(
  (select array_agg(id) from public.search_catalogue('argint', array['excerpt'])),
  array['93000000-0000-0000-0000-000000000001']::uuid[], 'a non-follower never finds a followers-only excerpt'
);
select is(
  (select array_agg(title order by title) from public.search_catalogue('lunar', array['author', 'work'])),
  array['Ana Lunar', 'Peisaj lunar', 'Ziua lunară'], 'a blocked author and their works are not found'
);

-- Paging: a page size and offset per category, in a stable order.
select is(
  (select array_agg(title order by category) from public.search_catalogue('lunar', array['author', 'reader'], 1, 0)),
  array['Ana Lunar', 'Radu Lunar'], 'the page size applies to each category'
);
select throws_ok($$ select * from public.search_catalogue('lunar', null, 51) $$, '22023', null, 'at most 50 results per category');

-- A person turns hiding on and off; nobody else can.
set local request.jwt.claims to '{"sub": "91000000-0000-0000-0000-000000000003", "role": "authenticated"}';
update public.profiles set hidden_from_search = false where id = '91000000-0000-0000-0000-000000000003';
update public.profiles set hidden_from_search = true where id = '91000000-0000-0000-0000-000000000002';
select is(
  (select array_agg(title order by title) from public.search_catalogue('hidden', array['reader'])),
  array['Luna Hidden'], 'turning it off makes the reader findable again'
);
select is(
  (select hidden_from_search from public.profiles where id = '91000000-0000-0000-0000-000000000002'), false,
  'another account cannot hide someone'
);

select * from finish();
rollback;
