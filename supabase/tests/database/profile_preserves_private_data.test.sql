begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Ana is an author, Radu a reader, Pagina a publication, Fane follows Ana, Bianca another author.
insert into auth.users (id, email, raw_user_meta_data) values
  ('61000000-0000-0000-0000-000000000001', 'profile-ana@test.local', '{"display_name": "Ana"}'),
  ('61000000-0000-0000-0000-000000000002', 'profile-radu@test.local', '{"display_name": "Radu"}'),
  ('61000000-0000-0000-0000-000000000003', 'profile-pagina@test.local',
   '{"display_name": "Pagina", "account_kind": "publisher", "publisher_kind": "publishing_house"}'),
  ('61000000-0000-0000-0000-000000000004', 'profile-fane@test.local', '{"display_name": "Fane"}'),
  ('61000000-0000-0000-0000-000000000005', 'profile-bianca@test.local', '{"display_name": "Bianca"}');
update public.profiles set author_enabled = true, pen_name = 'A. Pop', bio = 'Scriu proză scurtă.'
  where id = '61000000-0000-0000-0000-000000000001';
update public.profiles set author_enabled = true where id = '61000000-0000-0000-0000-000000000005';
update public.private_contacts set phone = '+40711111111' where user_id = '61000000-0000-0000-0000-000000000001';
update public.publishers set approval_status = 'approved', intro = 'Publicăm proză.'
  where id = '61000000-0000-0000-0000-000000000003';
insert into public.follows (follower_id, followed_id) values
  ('61000000-0000-0000-0000-000000000004', '61000000-0000-0000-0000-000000000001');

-- Ana's works: a public project, a private project and a published book; three catalogue books.
insert into public.works (id, title, owner_id, source, visibility, is_published) values
  ('62000000-0000-0000-0000-000000000001', 'Proiect public', '61000000-0000-0000-0000-000000000001', 'author', 'public', false),
  ('62000000-0000-0000-0000-000000000002', 'Proiect secret', '61000000-0000-0000-0000-000000000001', 'author', 'private', false),
  ('62000000-0000-0000-0000-000000000003', 'Carte apărută', '61000000-0000-0000-0000-000000000001', 'author', 'public', true);
insert into public.works (id, title, source, visibility, is_published) values
  ('62000000-0000-0000-0000-000000000011', 'Inspirație publică', 'manual', 'public', true),
  ('62000000-0000-0000-0000-000000000012', 'Doar citită', 'manual', 'public', true),
  ('62000000-0000-0000-0000-000000000013', 'Inspirație privată', 'manual', 'public', true);
insert into public.library_entries (user_id, work_id, shelf, is_public, is_inspiration) values
  ('61000000-0000-0000-0000-000000000001', '62000000-0000-0000-0000-000000000011', 'read', true, true),
  ('61000000-0000-0000-0000-000000000001', '62000000-0000-0000-0000-000000000012', 'read', true, false),
  ('61000000-0000-0000-0000-000000000001', '62000000-0000-0000-0000-000000000013', 'read', false, true),
  ('61000000-0000-0000-0000-000000000002', '62000000-0000-0000-0000-000000000012', 'reading', true, false),
  ('61000000-0000-0000-0000-000000000002', '62000000-0000-0000-0000-000000000011', 'to_read', false, false);

-- Excerpts of the public project: public, followers-only and one never published.
insert into public.contents (id, kind, account_id, work_id) values
  ('63000000-0000-0000-0000-000000000001', 'excerpt', '61000000-0000-0000-0000-000000000001', '62000000-0000-0000-0000-000000000001'),
  ('63000000-0000-0000-0000-000000000002', 'excerpt', '61000000-0000-0000-0000-000000000001', '62000000-0000-0000-0000-000000000001'),
  ('63000000-0000-0000-0000-000000000003', 'excerpt', '61000000-0000-0000-0000-000000000001', '62000000-0000-0000-0000-000000000001'),
  ('63000000-0000-0000-0000-000000000004', 'excerpt', '61000000-0000-0000-0000-000000000001', '62000000-0000-0000-0000-000000000003');
insert into public.excerpts (content_id, share_kind, source, audience) values
  ('63000000-0000-0000-0000-000000000001', 'excerpt', 'own_work', 'public'),
  ('63000000-0000-0000-0000-000000000002', 'excerpt', 'own_work', 'followers'),
  ('63000000-0000-0000-0000-000000000003', 'excerpt', 'own_work', 'public'),
  ('63000000-0000-0000-0000-000000000004', 'excerpt', 'own_work', 'public');
insert into public.text_versions (id, excerpt_id, body, sha256) values
  ('64000000-0000-0000-0000-000000000001', '63000000-0000-0000-0000-000000000001', '<p>Fragment public</p>', repeat('a', 64)),
  ('64000000-0000-0000-0000-000000000002', '63000000-0000-0000-0000-000000000002', '<p>Fragment pentru urmăritori</p>', repeat('b', 64)),
  ('64000000-0000-0000-0000-000000000003', '63000000-0000-0000-0000-000000000003', '<p>Fragment nepublicat</p>', repeat('c', 64)),
  ('64000000-0000-0000-0000-000000000004', '63000000-0000-0000-0000-000000000004', '<p>Din carte</p>', repeat('d', 64));
update public.excerpts set published_version_id = '64000000-0000-0000-0000-000000000001'
  where content_id = '63000000-0000-0000-0000-000000000001';
update public.excerpts set published_version_id = '64000000-0000-0000-0000-000000000002'
  where content_id = '63000000-0000-0000-0000-000000000002';
update public.excerpts set published_version_id = '64000000-0000-0000-0000-000000000004'
  where content_id = '63000000-0000-0000-0000-000000000004';

-- A private submission from Ana to Pagina, with an evaluation.
insert into public.manuscript_versions (id, work_id, storage_path, sha256, byte_size, page_count) values
  ('65000000-0000-0000-0000-000000000001', '62000000-0000-0000-0000-000000000002', 'profile/secret.pdf', repeat('e', 64), 100, 1);
insert into public.calls (id, publisher_id, title, opens_at, accepted_languages, published_at) values
  ('66000000-0000-0000-0000-000000000001', '61000000-0000-0000-0000-000000000003', 'Apel deschis', now() - interval '1 day', '{ro}', now());
insert into public.submissions (id, author_id, work_id, version_id, publisher_id, call_id, contact_email, contact_phone,
  rights_declared_at, contact_consent_at, accepted_policy, idempotency_key) values
  ('67000000-0000-0000-0000-000000000001', '61000000-0000-0000-0000-000000000001', '62000000-0000-0000-0000-000000000002',
   '65000000-0000-0000-0000-000000000001', '61000000-0000-0000-0000-000000000003', '66000000-0000-0000-0000-000000000001',
   'profile-ana@test.local', '+40711111111', now(), now(), '{"sharing_policy": "author_controlled"}', gen_random_uuid());
insert into public.evaluations (submission_id, stood_out) values ('67000000-0000-0000-0000-000000000001', 'Ritmul');

create temp table ids (name text primary key, id uuid) on commit drop;
grant select, insert on ids to authenticated;

set local role authenticated;

-- Radu, a reader, opens Ana's profile.
set local request.jwt.claims to '{"sub": "61000000-0000-0000-0000-000000000002", "role": "authenticated"}';

select is(public.get_profile('61000000-0000-0000-0000-000000000001') ->> 'name', 'A. Pop',
  'the pen name is the profile name');
select is(public.get_profile('61000000-0000-0000-0000-000000000001') ->> 'isAuthor', 'true', 'Ana is shown as an author');
select is(
  (select array_agg(w ->> 'title') from jsonb_array_elements(public.get_profile('61000000-0000-0000-0000-000000000001') -> 'workInProgress') w),
  array['Proiect public'],
  'Work in progress lists only public, unpublished works'
);
select is(
  (select array_agg(e ->> 'id') from jsonb_array_elements(public.get_profile('61000000-0000-0000-0000-000000000001') -> 'workInProgress') w,
     jsonb_array_elements(w -> 'excerpts') e),
  array['63000000-0000-0000-0000-000000000001'],
  'a non-follower sees only the public published excerpt of the project'
);
select is(
  (select array_agg(g ->> 'title') from jsonb_array_elements(public.get_profile('61000000-0000-0000-0000-000000000001') -> 'excerptGroups') g),
  array['Carte apărută'],
  'excerpts of works outside Work in progress are grouped by their work'
);
select is(
  (select array_agg(i ->> 'title') from jsonb_array_elements(public.get_profile('61000000-0000-0000-0000-000000000001') -> 'inspirations') i),
  array['Inspirație publică'],
  'Inspirations shows only public entries marked as inspiration'
);
select is(jsonb_array_length(public.get_profile('61000000-0000-0000-0000-000000000001') -> 'library'), 0,
  'an author profile does not list the rest of the library');
select is(
  (select array_agg(i ->> 'title') from jsonb_array_elements(public.get_profile('61000000-0000-0000-0000-000000000002') -> 'library') i),
  array['Doar citită'],
  'a reader profile lists only public library entries'
);
select ok(
  public.get_profile('61000000-0000-0000-0000-000000000001')::text !~ 'secret|profile-ana@test.local|40711111111|Ritmul|67000000|profile/secret.pdf|Apel deschis',
  'the author profile shows no private work, contact, submission, evaluation, file or recipient'
);
select ok(
  public.get_profile('61000000-0000-0000-0000-000000000003')::text !~ 'Ana|A\. Pop|67000000|Ritmul|profile-ana',
  'the publication profile shows no submitting author, submission or evaluation'
);
select is(
  (select array_agg(c ->> 'title') from jsonb_array_elements(public.get_profile('61000000-0000-0000-0000-000000000003') -> 'openCalls') c),
  array['Apel deschis'],
  'the publication profile lists its open calls'
);
select is(public.get_profile('61000000-0000-0000-0000-000000000003') -> 'publisher' ->> 'intro', 'Publicăm proză.',
  'the publication profile shows its introduction');

-- Fane follows Ana, so he also sees the followers-only excerpt.
set local request.jwt.claims to '{"sub": "61000000-0000-0000-0000-000000000004", "role": "authenticated"}';
select is(
  (select array_agg(e ->> 'id' order by e ->> 'id') from jsonb_array_elements(public.get_profile('61000000-0000-0000-0000-000000000001') -> 'workInProgress') w,
     jsonb_array_elements(w -> 'excerpts') e),
  array['63000000-0000-0000-0000-000000000001', '63000000-0000-0000-0000-000000000002'],
  'a follower also sees the followers-only excerpt, never the unpublished one'
);
select is(public.get_profile('61000000-0000-0000-0000-000000000001') ->> 'following', 'true', 'the profile says Fane follows Ana');

-- Portfolio: only authors write, and only their own entries.
set local request.jwt.claims to '{"sub": "61000000-0000-0000-0000-000000000002", "role": "authenticated"}';
select throws_ok(
  $$ select public.save_portfolio_entry(null, 'book', 'Cartea lui Radu', null, 2020, null, null) $$,
  '42501', null, 'a reader without an author profile cannot add portfolio entries'
);
set local request.jwt.claims to '{"sub": "61000000-0000-0000-0000-000000000003", "role": "authenticated"}';
select throws_ok(
  $$ select public.save_portfolio_entry(null, 'book', 'Catalogul nostru', null, 2020, null, null) $$,
  '42501', null, 'a publication cannot add portfolio entries'
);
select throws_ok(
  $$ insert into public.portfolio_entries (author_id, kind, title) values ('61000000-0000-0000-0000-000000000001', 'book', 'Fals') $$,
  '42501', null, 'portfolio entries are written only through the functions'
);

set local request.jwt.claims to '{"sub": "61000000-0000-0000-0000-000000000001", "role": "authenticated"}';
insert into ids select 'entry', public.save_portfolio_entry(null, 'magazine', 'Povestire', 'Revista Ateneu', 2024,
  'https://example.org/povestire', null);
select is(
  (select title || '|' || outlet || '|' || year from public.portfolio_entries where id = (select id from ids where name = 'entry')),
  'Povestire|Revista Ateneu|2024', 'an author adds a portfolio entry'
);
reset role;
select is(
  (select count(*)::int from public.domain_events where kind = 'author_published'
     and subject_id = (select id from ids where name = 'entry')
     and recipient_ids = array['61000000-0000-0000-0000-000000000004'::uuid]),
  1, 'a new portfolio entry tells the followers'
);
set local role authenticated;
select throws_ok(
  $$ select public.save_portfolio_entry(null, 'book', 'Prea veche', null, 1799, null, null) $$,
  '22023', null, 'the year cannot be before 1800'
);
select throws_ok(
  format($$ select public.save_portfolio_entry(null, 'book', 'Din viitor', null, %s, null, null) $$,
    extract(year from now())::int + 1),
  '22023', null, 'the year cannot be in the future'
);
select throws_ok(
  $$ select public.save_portfolio_entry(null, 'book', 'Legată de secret', null, null, null, '62000000-0000-0000-0000-000000000002') $$,
  '42501', null, 'a portfolio entry cannot link a private work'
);
select lives_ok(
  $$ select public.save_portfolio_entry((select id from ids where name = 'entry'), 'magazine', 'Povestire revizuită',
       'Revista Ateneu', 2023, null, null) $$,
  'the author edits her own entry'
);
select is((select title from public.portfolio_entries where id = (select id from ids where name = 'entry')),
  'Povestire revizuită', 'the edit is saved');
reset role;
select is(
  (select count(*)::int from public.domain_events where kind = 'author_published'
     and subject_id = (select id from ids where name = 'entry')),
  1, 'editing an entry does not notify followers again'
);
set local role authenticated;

-- Radu sees the entry on Ana's profile, in the portfolio.
set local request.jwt.claims to '{"sub": "61000000-0000-0000-0000-000000000002", "role": "authenticated"}';
select is(
  (select array_agg(p ->> 'title') from jsonb_array_elements(public.get_profile('61000000-0000-0000-0000-000000000001') -> 'portfolio') p),
  array['Povestire revizuită'], 'the portfolio is public'
);

-- Bianca cannot touch Ana's entry.
set local request.jwt.claims to '{"sub": "61000000-0000-0000-0000-000000000005", "role": "authenticated"}';
select throws_ok(
  $$ select public.save_portfolio_entry((select id from ids where name = 'entry'), 'book', 'Furată', null, null, null, null) $$,
  'P0002', null, 'another author cannot edit the entry'
);
select throws_ok(
  $$ select public.delete_portfolio_entry((select id from ids where name = 'entry')) $$,
  'P0002', null, 'another author cannot delete the entry'
);

set local request.jwt.claims to '{"sub": "61000000-0000-0000-0000-000000000001", "role": "authenticated"}';
select lives_ok($$ select public.delete_portfolio_entry((select id from ids where name = 'entry')) $$,
  'the author deletes her own entry');
select is((select count(*)::int from public.portfolio_entries where author_id = '61000000-0000-0000-0000-000000000001'), 0,
  'the entry is gone');

-- Work in progress is the author's explicit choice.
select lives_ok($$ select public.set_work_visibility('62000000-0000-0000-0000-000000000002', 'public') $$,
  'the author shows a project on her profile');
set local request.jwt.claims to '{"sub": "61000000-0000-0000-0000-000000000005", "role": "authenticated"}';
select throws_ok($$ select public.set_work_visibility('62000000-0000-0000-0000-000000000002', 'private') $$,
  'P0002', null, 'nobody else changes the visibility of a work');
set local request.jwt.claims to '{"sub": "61000000-0000-0000-0000-000000000001", "role": "authenticated"}';
select lives_ok($$ select public.set_work_visibility('62000000-0000-0000-0000-000000000002', 'private') $$,
  'the author hides it again');
select throws_ok($$ select public.set_work_visibility('62000000-0000-0000-0000-000000000011', 'private') $$,
  'P0002', null, 'a catalogue book has no owner, so nobody changes its visibility');

-- Associations: the publication proposes, the author confirms.
select throws_ok($$ select public.propose_association('61000000-0000-0000-0000-000000000005') $$,
  '42501', null, 'only a publication proposes an association');
set local request.jwt.claims to '{"sub": "61000000-0000-0000-0000-000000000003", "role": "authenticated"}';
select throws_ok($$ select public.propose_association('61000000-0000-0000-0000-000000000002') $$,
  '22023', null, 'only an author can be associated');
insert into ids select 'assoc', public.propose_association('61000000-0000-0000-0000-000000000001');
select is(public.propose_association('61000000-0000-0000-0000-000000000001'), (select id from ids where name = 'assoc'),
  'proposing again returns the same request');
reset role;
select is(
  (select count(*)::int from public.domain_events where kind = 'association_proposed'
     and recipient_ids = array['61000000-0000-0000-0000-000000000001'::uuid]),
  1, 'the author is told about the request once'
);
set local role authenticated;

set local request.jwt.claims to '{"sub": "61000000-0000-0000-0000-000000000002", "role": "authenticated"}';
select is(jsonb_array_length(public.get_profile('61000000-0000-0000-0000-000000000003') -> 'authors'), 0,
  'a pending association is absent from the publication profile');
select is(jsonb_array_length(public.get_profile('61000000-0000-0000-0000-000000000001') -> 'publications'), 0,
  'a pending association is absent from the author profile');
select is((select count(*)::int from public.author_publisher_associations where status = 'pending'), 0, 'others cannot read a pending association');

set local request.jwt.claims to '{"sub": "61000000-0000-0000-0000-000000000005", "role": "authenticated"}';
select throws_ok($$ select public.confirm_association((select id from ids where name = 'assoc'), true) $$,
  'P0002', null, 'only the named author answers');

set local request.jwt.claims to '{"sub": "61000000-0000-0000-0000-000000000001", "role": "authenticated"}';
select is((select status::text from public.author_publisher_associations where id = (select id from ids where name = 'assoc')), 'pending', 'the author sees her request');
select lives_ok($$ select public.confirm_association((select id from ids where name = 'assoc'), true) $$,
  'the author confirms');
select throws_ok($$ select public.confirm_association((select id from ids where name = 'assoc'), false) $$,
  '22023', null, 'an answered request cannot be answered again');

set local request.jwt.claims to '{"sub": "61000000-0000-0000-0000-000000000002", "role": "authenticated"}';
select is(
  (select array_agg(a ->> 'name') from jsonb_array_elements(public.get_profile('61000000-0000-0000-0000-000000000003') -> 'authors') a),
  array['A. Pop'], 'a confirmed author appears on the publication profile'
);
select is(
  (select array_agg(p ->> 'name') from jsonb_array_elements(public.get_profile('61000000-0000-0000-0000-000000000001') -> 'publications') p),
  array['Pagina'], 'the confirmed publication appears on the author profile'
);

-- Posts on the profile: the account's own posts only, newest first, excerpts excluded.
set local request.jwt.claims to '{"sub": "61000000-0000-0000-0000-000000000001", "role": "authenticated"}';
select public.create_post(body => 'Prima postare');
select public.create_post(body => 'A doua postare');
-- One transaction has one now(), so the first post is moved an hour back.
reset role;
update public.contents c set created_at = now() - interval '1 hour'
  from public.posts p where p.content_id = c.id and p.body = 'Prima postare';
set local role authenticated;
set local request.jwt.claims to '{"sub": "61000000-0000-0000-0000-000000000004", "role": "authenticated"}';
select public.create_post(body => 'Postarea lui Fane');
set local request.jwt.claims to '{"sub": "61000000-0000-0000-0000-000000000002", "role": "authenticated"}';
select is(
  (select array_agg(p ->> 'body') from public.profile_posts('61000000-0000-0000-0000-000000000001') p),
  array['A doua postare', 'Prima postare'], 'the profile lists only that account''s posts, newest first'
);
select is(
  (select array_agg(p ->> 'body') from public.profile_posts('61000000-0000-0000-0000-000000000001', page_size => 1) p),
  array['A doua postare'], 'profile posts are paginated'
);

-- Blocking: the profile is unavailable to both and no proposal crosses a block.
set local request.jwt.claims to '{"sub": "61000000-0000-0000-0000-000000000001", "role": "authenticated"}';
select public.set_block('61000000-0000-0000-0000-000000000002', true);
select is(public.get_profile('61000000-0000-0000-0000-000000000002') ->> 'blocked', 'true', 'the blocker sees that she blocked Radu');
select is(public.get_profile('61000000-0000-0000-0000-000000000002') -> 'library', null, 'and nothing else of his profile');
set local request.jwt.claims to '{"sub": "61000000-0000-0000-0000-000000000002", "role": "authenticated"}';
select is(public.get_profile('61000000-0000-0000-0000-000000000001') ->> 'unavailable', 'true', 'the blocked reader gets no profile');
select is(public.get_profile('61000000-0000-0000-0000-000000000001') -> 'workInProgress', null, 'and no sections');
select is((select count(*)::int from public.profile_posts('61000000-0000-0000-0000-000000000001')), 0,
  'and none of her posts');
set local request.jwt.claims to '{"sub": "61000000-0000-0000-0000-000000000005", "role": "authenticated"}';
select public.set_block('61000000-0000-0000-0000-000000000003', true);
set local request.jwt.claims to '{"sub": "61000000-0000-0000-0000-000000000003", "role": "authenticated"}';
select throws_ok($$ select public.propose_association('61000000-0000-0000-0000-000000000005') $$,
  '42501', null, 'no association request crosses a block');

select is(public.get_profile('69000000-0000-0000-0000-000000000000'), null, 'an unknown account has no profile');

select * from finish();
rollback;
