-- Local only: `supabase db reset` loads this file; it is never pushed to the hosted project.
-- Three approved publications (one of each kind) with calls, a reader and a writer.
-- Password for all of them: parola_test. Accounts are listed in docs/technical/02-test-accounts.md.
-- No manuscripts here: their files need the upload function.
-- Never run this against a hosted database (`db reset --linked`, `db push --include-seed`, preview branches).

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change, email_change_token_new)
select '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
  extensions.crypt('parola_test', extensions.gen_salt('bf')), now(),
  '{"provider": "email", "providers": ["email"]}',
  jsonb_build_object('display_name', u.name, 'locale', 'ro', 'account_kind', 'publisher', 'publisher_kind', u.kind),
  now(), now(), '', '', '', ''
from (values
  ('d0000000-0000-4000-8000-000000000001'::uuid, 'editura@lisette.local', 'Editura Pagina Albă', 'publishing_house'),
  ('d0000000-0000-4000-8000-000000000002', 'revista@lisette.local', 'Revista Vatra Nouă', 'literary_magazine'),
  ('d0000000-0000-4000-8000-000000000003', 'editor@lisette.local', 'Ioana Marin, editor independent', 'independent_editor')
) u (id, email, name, kind);

-- Two people: a reader (author profile off) and a writer (author profile on, phone set so it can submit).
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change, email_change_token_new)
select '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
  extensions.crypt('parola_test', extensions.gen_salt('bf')), now(),
  '{"provider": "email", "providers": ["email"]}',
  jsonb_build_object('display_name', u.name, 'locale', 'ro'),
  now(), now(), '', '', '', ''
from (values
  ('d0000000-0000-4000-8000-000000000011'::uuid, 'cititor@lisette.local', 'Mihai Dobre'),
  ('d0000000-0000-4000-8000-000000000012', 'scriitor@lisette.local', 'Ana Popescu')
) u (id, email, name);

update public.profiles
set author_enabled = true, author_activated_at = now(), pen_name = 'Ana Popescu',
  bio = 'Scriu proză scurtă și lucrez la primul meu roman.'
where id = 'd0000000-0000-4000-8000-000000000012';

update public.private_contacts set phone = '+40712345678' where user_id = 'd0000000-0000-4000-8000-000000000012';

-- Password sign-in needs an email identity for each user.
insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), u.id, u.id::text, 'email',
  jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true), now(), now(), now()
from auth.users u where u.email like '%@lisette.local';

update public.publishers p
set approval_status = 'approved', verification_method = 'direct_confirmation', reviewed_at = now(), intro = i.intro
from (values
  ('d0000000-0000-4000-8000-000000000001'::uuid, 'Publicăm proză contemporană și debuturi românești.'),
  ('d0000000-0000-4000-8000-000000000002', 'Revistă lunară de poezie și proză scurtă.'),
  ('d0000000-0000-4000-8000-000000000003', 'Citesc și redactez proză scurtă și nuvele.')
) i (id, intro)
where p.id = i.id;

insert into public.publisher_genres (publisher_id, genre_id)
select g.publisher_id, genres.id
from (values
  ('d0000000-0000-4000-8000-000000000001'::uuid, 'novel'), ('d0000000-0000-4000-8000-000000000001', 'short_fiction'),
  ('d0000000-0000-4000-8000-000000000002', 'poetry'), ('d0000000-0000-4000-8000-000000000002', 'short_fiction'),
  ('d0000000-0000-4000-8000-000000000003', 'short_fiction'), ('d0000000-0000-4000-8000-000000000003', 'novella')
) g (publisher_id, code)
join public.genres on genres.code = g.code;

-- Open: two at the publishing house, one at the editor. The magazine has one closed call and one draft.
insert into public.calls (id, publisher_id, title, description, opens_at, closes_at, accepted_languages,
  req_full_manuscript, req_synopsis, req_sample, req_genre, req_author_intro, published_at)
values
  ('d1000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', 'Concurs de debut în proză 2027',
   'Căutăm primul tău roman sau volum de proză scurtă.', now() - interval '3 days', now() + interval '60 days', '{ro}',
   true, true, true, false, true, now()),
  ('d1000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000001', 'Manuscrise de roman',
   'Primim oricând manuscrise de roman.', now() - interval '30 days', null, '{ro,en}',
   true, true, false, false, false, now()),
  ('d1000000-0000-4000-8000-000000000003', 'd0000000-0000-4000-8000-000000000002', 'Număr de toamnă: poezie',
   null, now() - interval '60 days', now() - interval '10 days', '{ro}',
   true, false, false, false, false, now()),
  ('d1000000-0000-4000-8000-000000000004', 'd0000000-0000-4000-8000-000000000002', 'Număr de iarnă',
   'Ciornă, încă nepublicată.', now(), null, '{ro}',
   true, false, false, false, false, null),
  ('d1000000-0000-4000-8000-000000000005', 'd0000000-0000-4000-8000-000000000003', 'Citesc proză scurtă',
   'Trimite-mi o povestire sau o nuvelă.', now() - interval '7 days', null, '{ro,en}',
   true, true, false, true, false, now());

insert into public.call_genres (call_id, genre_id)
select c.call_id, genres.id
from (values
  ('d1000000-0000-4000-8000-000000000001'::uuid, 'novel'), ('d1000000-0000-4000-8000-000000000001', 'short_fiction'),
  ('d1000000-0000-4000-8000-000000000005', 'short_fiction'), ('d1000000-0000-4000-8000-000000000005', 'novella')
) c (call_id, code)
join public.genres on genres.code = c.code;
-- Local book-page fixtures. These require the standard local test accounts.
insert into public.works (id,title,description,owner_id,is_published,author_names,publisher_name,visibility,source) values
 ('d4200000-0000-4000-8000-000000000001','Grădina dintre pagini','Povestiri despre locuri care rămân cu noi.','d0000000-0000-4000-8000-000000000012',true,array['Ana Popescu'],'Editura Pagina Albă','public','author'),
 ('d4200000-0000-4000-8000-000000000002','Orașul de hârtie','Un roman despre drumuri și întoarceri.','d0000000-0000-4000-8000-000000000012',true,array['Ana Popescu'],'Editura Pagina Albă','public','author'),
 ('d4200000-0000-4000-8000-000000000003','Casa de la capătul verii','Un proiect în lucru.','d0000000-0000-4000-8000-000000000012',false,array['Ana Popescu'],null,'public','author'),
 ('d4200000-0000-4000-8000-000000000004','Caiet privat','Un proiect privat.','d0000000-0000-4000-8000-000000000012',false,array['Ana Popescu'],null,'private','author'),
 ('d4200000-0000-4000-8000-000000000005','Povești de seară',null,null,true,array['Ioana Marin'],'Editura Pagina Albă','public','manual')
on conflict do nothing;
insert into public.work_authors(work_id,author_id,status)
select id,'d0000000-0000-4000-8000-000000000012','confirmed' from public.works
where id in ('d4200000-0000-4000-8000-000000000001','d4200000-0000-4000-8000-000000000002','d4200000-0000-4000-8000-000000000003','d4200000-0000-4000-8000-000000000004') on conflict do nothing;
insert into public.work_publishers(work_id,publisher_id,status)
select id,'d0000000-0000-4000-8000-000000000001','confirmed' from public.works
where id in ('d4200000-0000-4000-8000-000000000001','d4200000-0000-4000-8000-000000000002','d4200000-0000-4000-8000-000000000005') on conflict do nothing;
insert into public.contents(id,kind,account_id,work_id) values
 ('d4200000-0000-4000-8000-000000000010','post','d0000000-0000-4000-8000-000000000012','d4200000-0000-4000-8000-000000000001') on conflict do nothing;
insert into public.posts(content_id,body) values
 ('d4200000-0000-4000-8000-000000000010','Mă bucur să împărtășesc cu voi această carte.') on conflict do nothing;
-- Local 04.3 fixture: the reader reviews one published book.
insert into public.ratings (user_id, work_id, value) values
  ('d0000000-0000-4000-8000-000000000011', 'd4200000-0000-4000-8000-000000000001', 4)
on conflict (user_id, work_id) do nothing;
insert into public.reviews (id, user_id, work_id, body) values
  ('d4300000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000011', 'd4200000-0000-4000-8000-000000000001', 'O carte caldă, pe care am citit-o cu drag.')
on conflict (user_id, work_id) do nothing;

-- Additional local readers provide a visible rating distribution for 04.3.
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change, email_change_token_new)
select '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
  extensions.crypt('parola_test', extensions.gen_salt('bf')), now(),
  '{"provider": "email", "providers": ["email"]}',
  jsonb_build_object('display_name', u.name, 'locale', 'ro'),
  now(), now(), '', '', '', ''
from (values
  ('d0000000-0000-4000-8000-000000000021'::uuid, 'cititor2@lisette.local', 'Maria Stoica'),
  ('d0000000-0000-4000-8000-000000000022'::uuid, 'cititor3@lisette.local', 'Radu Ionescu'),
  ('d0000000-0000-4000-8000-000000000023'::uuid, 'cititor4@lisette.local', 'Elena Tudor'),
  ('d0000000-0000-4000-8000-000000000024'::uuid, 'cititor5@lisette.local', 'Andrei Mureșan')
) u (id, email, name)
on conflict do nothing;

insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), u.id, u.id::text, 'email',
  jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true), now(), now(), now()
from auth.users u where u.id in (
  'd0000000-0000-4000-8000-000000000021', 'd0000000-0000-4000-8000-000000000022',
  'd0000000-0000-4000-8000-000000000023', 'd0000000-0000-4000-8000-000000000024'
) on conflict do nothing;

insert into public.ratings (user_id, work_id, value) values
  ('d0000000-0000-4000-8000-000000000021', 'd4200000-0000-4000-8000-000000000001', 5),
  ('d0000000-0000-4000-8000-000000000022', 'd4200000-0000-4000-8000-000000000001', 4),
  ('d0000000-0000-4000-8000-000000000023', 'd4200000-0000-4000-8000-000000000001', 3),
  ('d0000000-0000-4000-8000-000000000024', 'd4200000-0000-4000-8000-000000000001', 5)
on conflict (user_id, work_id) do nothing;

-- Profiles (03.2): the writer's self-reported portfolio, and a request from the publishing house
-- that the writer can accept or decline on her profile.
insert into public.portfolio_entries (author_id, kind, title, outlet, year) values
  ('d0000000-0000-4000-8000-000000000012', 'magazine', 'Fereastra dinspre curte', 'Revista de Proză Scurtă', 2025),
  ('d0000000-0000-4000-8000-000000000012', 'anthology', 'Orașul de sub zăpadă', 'Antologia debutanților', 2024);

insert into public.author_publisher_associations (publisher_id, author_id) values
  ('d0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000012');
