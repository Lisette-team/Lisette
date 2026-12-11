begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Ana shares from two books, one with a public page and one private; Radu only reads.
insert into auth.users (id, email, raw_user_meta_data) values
  ('a1000000-0000-0000-0000-000000000001', 'cover-post-ana@test.local', '{"display_name": "Ana"}'),
  ('a1000000-0000-0000-0000-000000000002', 'cover-post-radu@test.local', '{"display_name": "Radu"}');
update public.profiles set author_enabled = true where id = 'a1000000-0000-0000-0000-000000000001';
insert into public.works (id, title, owner_id, source, visibility, is_published, cover_path, cover_title_color) values
  ('a2000000-0000-0000-0000-000000000001', 'Carte publică', 'a1000000-0000-0000-0000-000000000001', 'author', 'public', true, 'a1000000-0000-0000-0000-000000000001/covers/old.jpg', 2),
  ('a2000000-0000-0000-0000-000000000002', 'Carte privată', 'a1000000-0000-0000-0000-000000000001', 'author', 'private', true, 'a1000000-0000-0000-0000-000000000001/covers/secret.jpg', 1);
insert into public.contents (id, kind, account_id, work_id) values
  ('a3000000-0000-0000-0000-000000000001', 'excerpt', 'a1000000-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000001'),
  ('a3000000-0000-0000-0000-000000000002', 'excerpt', 'a1000000-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000002');
insert into public.excerpts (content_id, share_kind, source, audience) values
  ('a3000000-0000-0000-0000-000000000001', 'excerpt', 'own_work', 'public'),
  ('a3000000-0000-0000-0000-000000000002', 'excerpt', 'own_work', 'public');
insert into public.text_versions (id, excerpt_id, body, sha256) values
  ('a4000000-0000-0000-0000-000000000001', 'a3000000-0000-0000-0000-000000000001', '<p>Pagini</p>', repeat('a', 64)),
  ('a4000000-0000-0000-0000-000000000002', 'a3000000-0000-0000-0000-000000000002', '<p>Pagini</p>', repeat('b', 64));
update public.excerpts e set published_version_id = v.id from public.text_versions v where v.excerpt_id = e.content_id;

set local role authenticated;
set local request.jwt.claims to '{"sub": "a1000000-0000-0000-0000-000000000002", "role": "authenticated"}';
select is(public.post_card('a3000000-0000-0000-0000-000000000001') ->> 'coverPath', 'a1000000-0000-0000-0000-000000000001/covers/old.jpg', 'a share carries the book''s cover');
select is(public.post_card('a3000000-0000-0000-0000-000000000001') ->> 'coverTitleColor', '2', 'and the colour of the title written over it');
select is(public.post_card('a3000000-0000-0000-0000-000000000002') ->> 'coverPath', null, 'a reader gets no cover of a private book');

-- The owner changes the cover: the same post now shows the new one, nothing was copied into it.
set local request.jwt.claims to '{"sub": "a1000000-0000-0000-0000-000000000001", "role": "authenticated"}';
select public.set_work_cover('a2000000-0000-0000-0000-000000000001', null);
select is(public.post_card('a3000000-0000-0000-0000-000000000001') ->> 'coverPath', null, 'with the cover removed, the older post has none');
select is(public.post_card('a3000000-0000-0000-0000-000000000002') ->> 'coverPath', 'a1000000-0000-0000-0000-000000000001/covers/secret.jpg', 'the owner sees the cover of their own private book');

select * from finish();
rollback;
