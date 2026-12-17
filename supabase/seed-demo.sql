-- Local only: loaded by `supabase db reset` after seed.sql (see config.toml); never pushed to the hosted project.
-- Demo content that shows how the app should work: four writers and four publications with filled-in profiles,
-- two posts per writer, a contest or open call per publication, discoveries and events on the map.
-- Password for all accounts: parola_test. Safe to run again (fixed ids, on conflict do nothing).
-- Pictures are public-domain paintings in supabase/seed-images; `npm run seed:images` uploads them to the local storage.
-- Avatars and manuscripts are not seeded: profiles use the default backdrops.

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change, email_change_token_new)
select '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
  extensions.crypt('parola_test', extensions.gen_salt('bf')), now(),
  '{"provider": "email", "providers": ["email"]}',
  case when u.kind is null then jsonb_build_object('display_name', u.name, 'locale', 'ro')
       else jsonb_build_object('display_name', u.name, 'locale', 'ro', 'account_kind', 'publisher', 'publisher_kind', u.kind) end,
  now(), now(), '', '', '', ''
from (values
  ('d0000000-0000-4000-8000-000000000031'::uuid, 'irina@lisette.local', 'Irina Vasilescu', null),
  ('d0000000-0000-4000-8000-000000000032', 'matei@lisette.local', 'Matei Rusu', null),
  ('d0000000-0000-4000-8000-000000000033', 'sofia@lisette.local', 'Sofia Dragomir', null),
  ('d0000000-0000-4000-8000-000000000034', 'cezar@lisette.local', 'Cezar Lungu', null),
  ('d0000000-0000-4000-8000-000000000041', 'meridian@lisette.local', 'Editura Meridian', 'publishing_house'),
  ('d0000000-0000-4000-8000-000000000042', 'lanterna@lisette.local', 'Revista Lanterna', 'literary_magazine'),
  ('d0000000-0000-4000-8000-000000000043', 'nisip@lisette.local', 'Editura Cartea de Nisip', 'publishing_house'),
  ('d0000000-0000-4000-8000-000000000044', 'mara@lisette.local', 'Mara Enache, editor independent', 'independent_editor')
) u (id, email, name, kind)
on conflict do nothing;

insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), u.id, u.id::text, 'email',
  jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true), now(), now(), now()
from auth.users u
where u.id in (select ('d0000000-0000-4000-8000-0000000000' || n)::uuid from unnest(array['31','32','33','34','41','42','43','44']) n)
  and not exists (select 1 from auth.identities i where i.user_id = u.id);

-- Writers: author profile on, a pen name, a bio, links and a phone so they can send entries.
update public.profiles p
set author_enabled = true, author_activated_at = now(), pen_name = w.pen, bio = w.bio, backdrop = w.backdrop,
  links = w.links::jsonb
from (values
  ('d0000000-0000-4000-8000-000000000031'::uuid, 'Irina Vasilescu', 'Scriu proză scurtă despre orașe mici și oameni care pleacă. Locuiesc la Cluj și țin un atelier de scris în fiecare lună.', 'books',
   '[{"kind":"blog","url":"https://irinavasilescu.example.ro"},{"kind":"social","url":"https://instagram.com/irina.scrie"}]'),
  ('d0000000-0000-4000-8000-000000000032', 'Matei Rusu', 'Poet din Iași. Public în reviste din 2019; primul volum, „Lumina de după”, a apărut în 2024.', 'stars',
   '[{"kind":"website","url":"https://mateirusu.example.ro"}]'),
  ('d0000000-0000-4000-8000-000000000033', 'Sofia Dragomir', 'Scriu science-fiction cu rădăcini în folclor. Lucrez la a doua carte, un roman despre o stație spațială din Delta Dunării.', 'waves',
   '[{"kind":"blog","url":"https://sofiadragomir.example.ro"},{"kind":"social","url":"https://instagram.com/sofia.dragomir"}]'),
  ('d0000000-0000-4000-8000-000000000034', 'Cezar Lungu', 'Eseist și memorialist, născut la Brașov. Scriu despre cărți citite prea târziu și despre cum ne schimbă.', 'leaves',
   '[{"kind":"website","url":"https://cezarlungu.example.ro"}]')
) w (id, pen, bio, backdrop, links)
where p.id = w.id;

update public.private_contacts c set phone = w.phone
from (values
  ('d0000000-0000-4000-8000-000000000031'::uuid, '+40721000031'), ('d0000000-0000-4000-8000-000000000032', '+40721000032'),
  ('d0000000-0000-4000-8000-000000000033', '+40721000033'), ('d0000000-0000-4000-8000-000000000034', '+40721000034')
) w (id, phone)
where c.user_id = w.id;

-- Publications: approved, with an intro, a website, a backdrop and the genres they publish.
update public.publishers p
set approval_status = 'approved', verification_method = 'direct_confirmation', reviewed_at = now(),
  intro = i.intro, website = i.website, backdrop = i.backdrop
from (values
  ('d0000000-0000-4000-8000-000000000041'::uuid, 'Editură bucureșteană care publică proză contemporană și debuturi. Din 2012, peste 150 de titluri.', 'https://meridian.example.ro', 'books'),
  ('d0000000-0000-4000-8000-000000000042', 'Revistă literară trimestrială de poezie și proză scurtă, scoasă de un colectiv din Cluj.', 'https://lanterna.example.ro', 'stars'),
  ('d0000000-0000-4000-8000-000000000043', 'Editură mică din Sibiu, dedicată non-ficțiunii, eseului și memorialisticii.', 'https://cartea-de-nisip.example.ro', 'pages'),
  ('d0000000-0000-4000-8000-000000000044', 'Redactez și editez proză scurtă și nuvele. Răspund fiecărui autor, în maximum trei săptămâni.', 'https://maraenache.example.ro', 'endpaper')
) i (id, intro, website, backdrop)
where p.id = i.id;

insert into public.publisher_genres (publisher_id, genre_id)
select g.publisher_id, genres.id
from (values
  ('d0000000-0000-4000-8000-000000000041'::uuid, 'novel'), ('d0000000-0000-4000-8000-000000000041', 'short_fiction'), ('d0000000-0000-4000-8000-000000000041', 'sci_fi_fantasy'),
  ('d0000000-0000-4000-8000-000000000042', 'poetry'), ('d0000000-0000-4000-8000-000000000042', 'short_fiction'),
  ('d0000000-0000-4000-8000-000000000043', 'nonfiction'), ('d0000000-0000-4000-8000-000000000043', 'essay'), ('d0000000-0000-4000-8000-000000000043', 'memoir'),
  ('d0000000-0000-4000-8000-000000000044', 'short_fiction'), ('d0000000-0000-4000-8000-000000000044', 'novella')
) g (publisher_id, code)
join public.genres on genres.code = g.code
on conflict do nothing;

-- One published book per writer, with its publisher; the first post of each writer is about it.
insert into public.works (id, title, description, owner_id, is_published, author_names, publisher_name, visibility, source, language) values
 ('d5200000-0000-4000-8000-000000000001', 'Gara de la miezul nopții', 'Nouă povestiri despre cei care rămân pe peron.', 'd0000000-0000-4000-8000-000000000031', true, array['Irina Vasilescu'], 'Editura Meridian', 'public', 'author', 'ro'),
 ('d5200000-0000-4000-8000-000000000002', 'Lumina de după', 'Poeme scrise în trei ierni la Iași.', 'd0000000-0000-4000-8000-000000000032', true, array['Matei Rusu'], 'Revista Lanterna', 'public', 'author', 'ro'),
 ('d5200000-0000-4000-8000-000000000003', 'Stația din Deltă', 'Un roman SF despre o comunitate izolată între ape.', 'd0000000-0000-4000-8000-000000000033', true, array['Sofia Dragomir'], 'Editura Meridian', 'public', 'author', 'ro'),
 ('d5200000-0000-4000-8000-000000000004', 'Cărți citite târziu', 'Eseuri despre lecturi care ne găsesc la timp, chiar dacă întârzie.', 'd0000000-0000-4000-8000-000000000034', true, array['Cezar Lungu'], 'Editura Cartea de Nisip', 'public', 'author', 'ro')
on conflict do nothing;

insert into public.work_authors (work_id, author_id, status)
select w.id, w.owner_id, 'confirmed' from public.works w where w.id::text like 'd5200000-%' on conflict do nothing;

insert into public.work_publishers (work_id, publisher_id, status) values
 ('d5200000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000041', 'confirmed'),
 ('d5200000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000042', 'confirmed'),
 ('d5200000-0000-4000-8000-000000000003', 'd0000000-0000-4000-8000-000000000041', 'confirmed'),
 ('d5200000-0000-4000-8000-000000000004', 'd0000000-0000-4000-8000-000000000043', 'confirmed')
on conflict do nothing;

insert into public.author_publisher_associations (publisher_id, author_id, status, responded_at) values
 ('d0000000-0000-4000-8000-000000000041', 'd0000000-0000-4000-8000-000000000031', 'confirmed', now()),
 ('d0000000-0000-4000-8000-000000000041', 'd0000000-0000-4000-8000-000000000033', 'confirmed', now()),
 ('d0000000-0000-4000-8000-000000000042', 'd0000000-0000-4000-8000-000000000032', 'confirmed', now()),
 ('d0000000-0000-4000-8000-000000000043', 'd0000000-0000-4000-8000-000000000034', 'confirmed', now())
on conflict do nothing;

insert into public.portfolio_entries (author_id, kind, title, outlet, year)
select p.author_id, p.kind::public.portfolio_kind, p.title, p.outlet, p.year
from (values
  ('d0000000-0000-4000-8000-000000000031'::uuid, 'magazine', 'Ultimul tren spre Dej', 'Revista Lanterna', 2025),
  ('d0000000-0000-4000-8000-000000000032', 'magazine', 'Iarna dintre cuvinte', 'Revista Lanterna', 2024),
  ('d0000000-0000-4000-8000-000000000033', 'anthology', 'Apele care ascultă', 'Antologia Fantasticului Românesc', 2025),
  ('d0000000-0000-4000-8000-000000000034', 'magazine', 'Despre lectura târzie', 'Revista Fereastra', 2023)
) p (author_id, kind, title, outlet, year)
where not exists (select 1 from public.portfolio_entries e where e.author_id = p.author_id and e.title = p.title);

-- Pictures: book covers, publication banners and the covers of the calls.
update public.works w set cover_path = c.path
from (values
  ('d5200000-0000-4000-8000-000000000001'::uuid, 'd0000000-0000-4000-8000-000000000031/covers/gara.jpg'),
  ('d5200000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000032/covers/lumina.jpg'),
  ('d5200000-0000-4000-8000-000000000003', 'd0000000-0000-4000-8000-000000000033/covers/statia.jpg'),
  ('d5200000-0000-4000-8000-000000000004', 'd0000000-0000-4000-8000-000000000034/covers/carti.jpg')
) c (id, path) where w.id = c.id;
update public.publishers p set banner_path = b.path
from (values
  ('d0000000-0000-4000-8000-000000000041'::uuid, 'd0000000-0000-4000-8000-000000000041/banners/kiss.jpg'),
  ('d0000000-0000-4000-8000-000000000042', 'd0000000-0000-4000-8000-000000000042/banners/starry.jpg'),
  ('d0000000-0000-4000-8000-000000000043', 'd0000000-0000-4000-8000-000000000043/banners/carul.jpg'),
  ('d0000000-0000-4000-8000-000000000044', 'd0000000-0000-4000-8000-000000000044/banners/pearl.jpg')
) b (id, path) where p.id = b.id;

-- Two posts per writer, spread over the last days. The first one is about the writer's book.
insert into public.contents (id, kind, account_id, work_id, created_at, updated_at) values
 ('d5100000-0000-4000-8000-000000000001', 'post', 'd0000000-0000-4000-8000-000000000031', 'd5200000-0000-4000-8000-000000000001', now() - interval '2 hours', now() - interval '2 hours'),
 ('d5100000-0000-4000-8000-000000000002', 'post', 'd0000000-0000-4000-8000-000000000031', null, now() - interval '3 days', now() - interval '3 days'),
 ('d5100000-0000-4000-8000-000000000003', 'post', 'd0000000-0000-4000-8000-000000000032', 'd5200000-0000-4000-8000-000000000002', now() - interval '5 hours', now() - interval '5 hours'),
 ('d5100000-0000-4000-8000-000000000004', 'post', 'd0000000-0000-4000-8000-000000000032', null, now() - interval '2 days', now() - interval '2 days'),
 ('d5100000-0000-4000-8000-000000000005', 'post', 'd0000000-0000-4000-8000-000000000033', 'd5200000-0000-4000-8000-000000000003', now() - interval '9 hours', now() - interval '9 hours'),
 ('d5100000-0000-4000-8000-000000000006', 'post', 'd0000000-0000-4000-8000-000000000033', null, now() - interval '4 days', now() - interval '4 days'),
 ('d5100000-0000-4000-8000-000000000007', 'post', 'd0000000-0000-4000-8000-000000000034', 'd5200000-0000-4000-8000-000000000004', now() - interval '1 day', now() - interval '1 day'),
 ('d5100000-0000-4000-8000-000000000008', 'post', 'd0000000-0000-4000-8000-000000000034', null, now() - interval '6 days', now() - interval '6 days')
on conflict do nothing;

insert into public.posts (content_id, body) values
 ('d5100000-0000-4000-8000-000000000001', 'Azi a ajuns în librării „Gara de la miezul nopții”. Mulțumesc celor de la Editura Meridian că au crezut în povestirile astea despre peroane goale.'),
 ('d5100000-0000-4000-8000-000000000002', 'Atelierul de scris de sâmbătă a avut cea mai bună temă de până acum: descrie o cameră fără să spui cine a plecat din ea.'),
 ('d5100000-0000-4000-8000-000000000003', 'Am revăzut ultimele poeme din „Lumina de după”. Unele versuri au rămas neschimbate din prima iarnă, altele s-au scris de trei ori.'),
 ('d5100000-0000-4000-8000-000000000004', 'Nu mai cred că un poem e gata când nu mai ai ce adăuga. E gata când nu mai ai ce scoate.'),
 ('d5100000-0000-4000-8000-000000000005', '„Stația din Deltă” e în sfârșit pe rafturi. Mi-a luat patru ani și o vară întreagă petrecută pe un ponton lângă Sulina.'),
 ('d5100000-0000-4000-8000-000000000006', 'Întrebare pentru cei care scriu SF în română: cum traduceți „worldbuilding”? Eu spun „construcția lumii”, dar sună a șantier.'),
 ('d5100000-0000-4000-8000-000000000007', 'Despre „Cărți citite târziu”: cartea e despre lecturile care ne găsesc exact când trebuie, chiar dacă am întârziat cu ani.'),
 ('d5100000-0000-4000-8000-000000000008', 'Am recitit azi „Pe culmile disperării”, după douăzeci de ani. E o carte diferită când nu mai ești cel care a citit-o prima oară.')
on conflict do nothing;

-- One contest or open call per publication, announced with prizes, rules, rights and limits.
insert into public.calls (id, publisher_id, title, description, opens_at, closes_at, accepted_languages,
  req_full_manuscript, req_synopsis, req_sample, req_genre, req_author_intro, published_at, announcement) values
 ('d6000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000041', 'Premiul Meridian pentru debut în proză',
  'Căutăm primul volum de proză scurtă sau primul roman al unui autor care nu a publicat încă o carte. Câștigătorul este publicat în colecția „Prima ediție”.',
  now() - interval '5 days', now() + interval '75 days', '{ro}', true, true, true, false, true, now(),
  '{"kind":"contest","cover":null,"backdrop":"books","author":["name","email","phone"],"letter":true,"age":{"min":"18","max":""},
    "places":{"kind":"country","names":["România","Republica Moldova"]},"theme":null,
    "rights":{"work":"unpublished","terms":"first","months":""},"simultaneous":false,"ai":null,
    "limits":{"pages":"150","synopsisMin":"300","synopsisMax":"800","chapters":"2"},
    "reward":[{"name":"Premiul I","prize":"Publicarea volumului în colecția „Prima ediție”","cash":{"amount":"3000","currency":"RON"}},
              {"name":"Premiul II","prize":"","cash":{"amount":"1500","currency":"RON"}},
              {"name":"Premiul III","prize":"","cash":{"amount":"700","currency":"RON"}}],
    "works":[{"creation":"Manuscris","maximum":"1","unit":"words","minimumLength":"","maximumLength":""}],
    "conditions":{"age":"Vârsta minimă: 18 ani","location":"Țară: România, Republica Moldova","letter":"O scrisoare scurtă despre de ce participi.",
      "priorPublication":"Drepturi de autor: lucrare inedită · prima publicare, drepturile revin autorului după publicare",
      "simultaneous":"Lucrarea nu poate fi trimisă simultan la alte concursuri.","ai":"Utilizarea AI nu este permisă.",
      "manuscriptLimit":"Manuscris: maximum 150 de pagini","synopsisLimit":"Sinopsis: 300–800 de cuvinte","sampleLimit":"Capitole de probă: 2"}}'),
 ('d6000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000042', 'Concursul de poezie „Lanterna”',
  'Ediția de iarnă. Primim poeme inedite; cele mai bune apar în numărul din martie.',
  now() - interval '2 days', now() + interval '40 days', '{ro}', true, false, false, false, false, now(),
  '{"kind":"contest","cover":null,"backdrop":"stars","author":["penName","email"],"letter":false,"age":null,"places":null,"theme":"Lumina de iarnă",
    "rights":{"work":"unpublished","terms":"first","months":""},"simultaneous":true,"ai":null,"limits":{"pages":"10"},
    "reward":[{"name":"Premiul I","prize":"","cash":{"amount":"1000","currency":"RON"}},
              {"name":"Premiul II","prize":"","cash":{"amount":"500","currency":"RON"}},
              {"name":"Premiul III","prize":"Publicare în numărul de martie","cash":null}],
    "works":[{"creation":"Poem","maximum":"5","unit":"lines","minimumLength":"","maximumLength":""}],
    "conditions":{"theme":"Tema: Lumina de iarnă","priorPublication":"Drepturi de autor: lucrare inedită · prima publicare, drepturile revin autorului după publicare",
      "simultaneous":"Aceeași lucrare poate fi trimisă și la alte apeluri și concursuri.","ai":"Utilizarea AI nu este permisă.","manuscriptLimit":"Manuscris: maximum 10 pagini"}}'),
 ('d6000000-0000-4000-8000-000000000003', 'd0000000-0000-4000-8000-000000000043', 'Apel deschis: manuscrise de non-ficțiune',
  'Primim oricând propuneri de eseu, memorialistică sau non-ficțiune narativă. Răspundem în 60 de zile.',
  now() - interval '20 days', null, '{ro,en}', true, true, false, false, true, now(),
  '{"kind":"call","cover":null,"backdrop":"pages","author":["name","email"],"letter":true,"age":null,"places":null,"theme":null,
    "rights":{"work":"unpublished","terms":"nonexclusive","months":""},"simultaneous":true,"ai":["editing","research"],
    "limits":{"pages":"250","synopsisMin":"200","synopsisMax":"500"},
    "reward":{"min":"1000","max":"5000","currency":"RON"},
    "works":[{"creation":"Manuscris","maximum":"1","unit":"words","minimumLength":"","maximumLength":""}],
    "conditions":{"letter":"O scrisoare scurtă despre de ce participi.",
      "priorPublication":"Drepturi de autor: lucrare inedită · licență neexclusivă, autorul poate publica și în altă parte",
      "simultaneous":"Aceeași lucrare poate fi trimisă și la alte apeluri și concursuri.","ai":"Utilizarea AI este permisă: Editare și corectură, Cercetare",
      "manuscriptLimit":"Manuscris: maximum 250 de pagini","synopsisLimit":"Sinopsis: 200–500 de cuvinte"}}'),
 ('d6000000-0000-4000-8000-000000000004', 'd0000000-0000-4000-8000-000000000044', 'Concursul de proză scurtă „Prima pagină”',
  'O povestire de maximum 5.000 de cuvinte, în care prima pagină să nu se poată sări. Premii în euro.',
  now() - interval '1 day', now() + interval '25 days', '{ro,en}', true, false, false, false, true, now(),
  '{"kind":"contest","cover":null,"backdrop":"endpaper","author":["name","email"],"letter":false,"age":{"min":"16","max":"35"},
    "places":{"kind":"country","names":["România"]},"theme":null,
    "rights":{"work":"published","terms":"exclusive","months":"6"},"simultaneous":false,"ai":[],
    "limits":{"pages":"15"},
    "reward":[{"name":"Premiul I","prize":"","cash":{"amount":"800","currency":"EUR"}},
              {"name":"Premiul II","prize":"","cash":{"amount":"400","currency":"EUR"}}],
    "works":[{"creation":"Povestire","maximum":"1","unit":"words","minimumLength":"","maximumLength":"5000"}],
    "conditions":{"age":"Vârsta: 16–35 de ani","location":"Țară: România",
      "priorPublication":"Drepturi de autor: lucrare publicată înainte · licență exclusivă pentru 6 luni",
      "simultaneous":"Lucrarea nu poate fi trimisă simultan la alte concursuri.","ai":"Utilizarea AI este permisă.","manuscriptLimit":"Manuscris: maximum 15 pagini"}}')
on conflict do nothing;

update public.calls c set announcement = jsonb_set(c.announcement, '{cover}', to_jsonb(p.path))
from (values
  ('d6000000-0000-4000-8000-000000000001'::uuid, 'd0000000-0000-4000-8000-000000000041/banners/kiss.jpg'),
  ('d6000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000042/banners/starry.jpg'),
  ('d6000000-0000-4000-8000-000000000003', 'd0000000-0000-4000-8000-000000000043/banners/carul.jpg'),
  ('d6000000-0000-4000-8000-000000000004', 'd0000000-0000-4000-8000-000000000044/banners/pearl.jpg')
) p (id, path) where c.id = p.id;

insert into public.call_genres (call_id, genre_id)
select c.call_id, genres.id
from (values
  ('d6000000-0000-4000-8000-000000000001'::uuid, 'novel'), ('d6000000-0000-4000-8000-000000000001', 'short_fiction'),
  ('d6000000-0000-4000-8000-000000000002', 'poetry'),
  ('d6000000-0000-4000-8000-000000000003', 'nonfiction'), ('d6000000-0000-4000-8000-000000000003', 'essay'), ('d6000000-0000-4000-8000-000000000003', 'memoir'),
  ('d6000000-0000-4000-8000-000000000004', 'short_fiction')
) c (call_id, code)
join public.genres on genres.code = c.code
on conflict do nothing;

-- Discoveries on the map: a place, a hint, and the text shown once someone is near enough to unlock it.
create temporary table demo_discoveries (id uuid, creator uuid, title text, hint text, body text, lng float8, lat float8, image text) on commit drop;
insert into demo_discoveries values
 ('d7000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000031', 'Peronul de la miezul nopții', 'Unde se oprește ultimul tren din Cluj.', '<p>Aici am scris prima propoziție din „Gara de la miezul nopții”: <em>„Nimeni nu pleacă de tot, cineva rămâne mereu pe peron.”</em></p>', 23.5848, 46.7843, 'd0000000-0000-4000-8000-000000000031/discoveries/peron.jpg'),
 ('d7000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000032', 'Banca din Copou', 'O bancă sub tei, lângă Eminescu.', '<p>Primul poem din „Lumina de după” s-a scris pe banca asta, într-o dimineață de ianuarie.</p>', 27.5683, 47.1862, 'd0000000-0000-4000-8000-000000000032/discoveries/copou.jpg'),
 ('d7000000-0000-4000-8000-000000000003', 'd0000000-0000-4000-8000-000000000033', 'Debarcaderul', 'Unde începe Delta, pentru mine.', '<p>De pe debarcaderul ăsta am văzut stația care apare în carte, un contur pe apă la apus.</p>', 29.6706, 45.1604, 'd0000000-0000-4000-8000-000000000033/discoveries/debarcader.jpg'),
 ('d7000000-0000-4000-8000-000000000004', 'd0000000-0000-4000-8000-000000000034', 'Librăria de sub Tâmpa', 'Prima carte pe care am cumpărat-o singur.', '<p>În librăria asta am cumpărat, la paisprezece ani, cartea pe care am înțeles-o abia la patruzeci.</p>', 25.5944, 45.6415, 'd0000000-0000-4000-8000-000000000034/discoveries/libraria.jpg'),
 ('d7000000-0000-4000-8000-000000000005', 'd0000000-0000-4000-8000-000000000041', 'Sediul Editurii Meridian', 'Aici se aleg manuscrisele.', '<p>Joia, ușa asta e deschisă pentru autori: aducem cafea și citim împreună prima pagină.</p>', 26.0969, 44.4325, 'd0000000-0000-4000-8000-000000000041/discoveries/sediu.jpg'),
 ('d7000000-0000-4000-8000-000000000006', 'd0000000-0000-4000-8000-000000000042', 'Redacția Lanterna', 'Cinci oameni, o masă, mii de poeme.', '<p>La masa asta se decide ce intră în fiecare număr. Se votează, de obicei cu ceaiul în mână.</p>', 23.5919, 46.7712, 'd0000000-0000-4000-8000-000000000042/discoveries/redactie.jpg'),
 ('d7000000-0000-4000-8000-000000000007', 'd0000000-0000-4000-8000-000000000043', 'Piața Mare, Sibiu', 'Titlurile noastre, lângă fântână.', '<p>Din Piața Mare am plecat cu fiecare carte la primul târg de carte. Cea mai bună ședință de redacție a fost pe o bancă de aici.</p>', 24.1519, 45.7983, 'd0000000-0000-4000-8000-000000000043/discoveries/piata.jpg'),
 ('d7000000-0000-4000-8000-000000000008', 'd0000000-0000-4000-8000-000000000044', 'Cafeneaua din Timișoara', 'Unde citesc manuscrise, joi seara.', '<p>Dacă mă găsești aici joi seara, adu un text de o pagină. Îți spun sincer ce cred.</p>', 21.2272, 45.7537, 'd0000000-0000-4000-8000-000000000044/discoveries/cafenea.jpg'),
 ('d7000000-0000-4000-8000-000000000009', 'd0000000-0000-4000-8000-000000000031', 'Descoperire demo', 'Se deschide de oriunde, ca să o poți arăta într-un demo.', '<p>Aceasta este o descoperire de demonstrație: se deblochează de oriunde, fără să fii la locul ei. Aici apare textul pe care îl lasă un autor, alături de o imagine.</p><p><em>„Nimeni nu pleacă de tot, cineva rămâne mereu pe peron.”</em></p>', 26.0969, 44.4355, 'd0000000-0000-4000-8000-000000000031/discoveries/demo.jpg')

;
insert into public.discoveries (id, creator_id, title, hint, location, unlock_anywhere)
select d.id, d.creator, d.title, d.hint, extensions.st_setsrid(extensions.st_makepoint(d.lng, d.lat), 4326)::extensions.geography,
  d.id = 'd7000000-0000-4000-8000-000000000009'
from demo_discoveries d on conflict do nothing;
insert into public.discovery_variants (id, discovery_id, active)
select (replace(d.id::text, 'd7000000', 'd7100000'))::uuid, d.id, true from demo_discoveries d on conflict do nothing;
insert into public.discovery_variant_versions (id, variant_id, body, image_paths)
select (replace(d.id::text, 'd7000000', 'd7200000'))::uuid, (replace(d.id::text, 'd7000000', 'd7100000'))::uuid, d.body, array[d.image]
from demo_discoveries d on conflict do nothing;
-- Running the seed again also adds the pictures to rows that an earlier run created without them.
update public.discovery_variant_versions v set image_paths = array[d.image]
from demo_discoveries d where v.id = (replace(d.id::text, 'd7000000', 'd7200000'))::uuid and v.image_paths = '{}';
update public.discovery_variants v set current_version_id = (replace(v.discovery_id::text, 'd7000000', 'd7200000'))::uuid
where v.discovery_id in (select id from demo_discoveries) and v.current_version_id is null;

-- Events on the map, in the coming weeks.
insert into public.events (id, creator_id, title, description, starts_at, ends_at, timezone, venue, location, cover_path) values
 ('d8000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000041', 'Lansare „Stația din Deltă”', 'Sofia Dragomir citește din roman, apoi discuție cu publicul și autografe.',
  now() + interval '6 days' + interval '3 hours', now() + interval '6 days' + interval '5 hours', 'Europe/Bucharest', 'Librăria Meridian, București',
  extensions.st_setsrid(extensions.st_makepoint(26.0969, 44.4325), 4326)::extensions.geography, 'd0000000-0000-4000-8000-000000000041/events/wave.jpg'),
 ('d8000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000042', 'Seară de poezie Lanterna', 'Matei Rusu și alți patru poeți din numărul de iarnă citesc la lumina lanternelor.',
  now() + interval '10 days' + interval '4 hours', now() + interval '10 days' + interval '6 hours', 'Europe/Bucharest', 'Casa Tranzit, Cluj-Napoca',
  extensions.st_setsrid(extensions.st_makepoint(23.5919, 46.7712), 4326)::extensions.geography, 'd0000000-0000-4000-8000-000000000042/events/starry.jpg'),
 ('d8000000-0000-4000-8000-000000000003', 'd0000000-0000-4000-8000-000000000031', 'Atelier de proză scurtă', 'Un atelier de trei ore pentru începători: o poveste, o oră de scris, feedback.',
  now() + interval '14 days' + interval '2 hours', now() + interval '14 days' + interval '5 hours', 'Europe/Bucharest', 'Cafeneaua Hărnicia, Cluj-Napoca',
  extensions.st_setsrid(extensions.st_makepoint(23.6, 46.77), 4326)::extensions.geography, 'd0000000-0000-4000-8000-000000000031/events/house.jpg'),
 ('d8000000-0000-4000-8000-000000000004', 'd0000000-0000-4000-8000-000000000043', 'Târgul de carte de la Sibiu', 'Standul Editurii Cartea de Nisip: lansări, reduceri și întâlniri cu autorii.',
  now() + interval '21 days', now() + interval '23 days', 'Europe/Bucharest', 'Piața Mare, Sibiu',
  extensions.st_setsrid(extensions.st_makepoint(24.1519, 45.7983), 4326)::extensions.geography, 'd0000000-0000-4000-8000-000000000043/events/carul.jpg')
on conflict do nothing;
update public.events e set cover_path = c.path
from (values
  ('d8000000-0000-4000-8000-000000000001'::uuid, 'd0000000-0000-4000-8000-000000000041/events/wave.jpg'),
  ('d8000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000042/events/starry.jpg'),
  ('d8000000-0000-4000-8000-000000000003', 'd0000000-0000-4000-8000-000000000031/events/house.jpg'),
  ('d8000000-0000-4000-8000-000000000004', 'd0000000-0000-4000-8000-000000000043/events/carul.jpg')
) c (id, path) where e.id = c.id and e.cover_path is null;

insert into public.event_participants (event_id, account_id, status)
select e.id, e.creator_id, 'confirmed' from public.events e where e.id::text like 'd8000000-%' on conflict do nothing;

-- The local test readers follow some of them, so Home and Discover are not empty on a fresh database.
insert into public.follows (follower_id, followed_id)
select r.id, f.id
from (values ('d0000000-0000-4000-8000-000000000011'::uuid), ('d0000000-0000-4000-8000-000000000021')) r (id)
cross join (values ('d0000000-0000-4000-8000-000000000031'::uuid), ('d0000000-0000-4000-8000-000000000032'),
  ('d0000000-0000-4000-8000-000000000033'), ('d0000000-0000-4000-8000-000000000041')) f (id)
where exists (select 1 from auth.users u where u.id = r.id)
on conflict do nothing;

-- Reactions and comments on the demo posts, from the test readers and from the writers themselves.
insert into public.reactions (account_id, content_id, kind)
select r.account_id::uuid, c.id::uuid, r.kind::public.reaction_kind
from (values
  ('d0000000-0000-4000-8000-000000000011', 'd5100000-0000-4000-8000-000000000001', 'love'),
  ('d0000000-0000-4000-8000-000000000021', 'd5100000-0000-4000-8000-000000000001', 'love'),
  ('d0000000-0000-4000-8000-000000000022', 'd5100000-0000-4000-8000-000000000001', 'love'),
  ('d0000000-0000-4000-8000-000000000032', 'd5100000-0000-4000-8000-000000000001', 'okay'),
  ('d0000000-0000-4000-8000-000000000011', 'd5100000-0000-4000-8000-000000000002', 'okay'),
  ('d0000000-0000-4000-8000-000000000023', 'd5100000-0000-4000-8000-000000000002', 'love'),
  ('d0000000-0000-4000-8000-000000000011', 'd5100000-0000-4000-8000-000000000003', 'love'),
  ('d0000000-0000-4000-8000-000000000024', 'd5100000-0000-4000-8000-000000000003', 'love'),
  ('d0000000-0000-4000-8000-000000000031', 'd5100000-0000-4000-8000-000000000003', 'love'),
  ('d0000000-0000-4000-8000-000000000041', 'd5100000-0000-4000-8000-000000000003', 'okay'),
  ('d0000000-0000-4000-8000-000000000021', 'd5100000-0000-4000-8000-000000000004', 'love'),
  ('d0000000-0000-4000-8000-000000000022', 'd5100000-0000-4000-8000-000000000004', 'dislike'),
  ('d0000000-0000-4000-8000-000000000011', 'd5100000-0000-4000-8000-000000000005', 'love'),
  ('d0000000-0000-4000-8000-000000000021', 'd5100000-0000-4000-8000-000000000005', 'love'),
  ('d0000000-0000-4000-8000-000000000022', 'd5100000-0000-4000-8000-000000000005', 'love'),
  ('d0000000-0000-4000-8000-000000000023', 'd5100000-0000-4000-8000-000000000005', 'okay'),
  ('d0000000-0000-4000-8000-000000000041', 'd5100000-0000-4000-8000-000000000005', 'love'),
  ('d0000000-0000-4000-8000-000000000024', 'd5100000-0000-4000-8000-000000000006', 'okay'),
  ('d0000000-0000-4000-8000-000000000034', 'd5100000-0000-4000-8000-000000000006', 'love'),
  ('d0000000-0000-4000-8000-000000000011', 'd5100000-0000-4000-8000-000000000007', 'okay'),
  ('d0000000-0000-4000-8000-000000000022', 'd5100000-0000-4000-8000-000000000007', 'love'),
  ('d0000000-0000-4000-8000-000000000043', 'd5100000-0000-4000-8000-000000000007', 'love'),
  ('d0000000-0000-4000-8000-000000000021', 'd5100000-0000-4000-8000-000000000008', 'love'),
  ('d0000000-0000-4000-8000-000000000033', 'd5100000-0000-4000-8000-000000000008', 'love')
) r (account_id, content_id, kind)
join public.contents c on c.id = r.content_id::uuid
on conflict do nothing;

insert into public.comments (id, content_id, parent_id, account_id, body, created_at)
select k.id::uuid, k.content_id::uuid, k.parent_id::uuid, k.account_id::uuid, k.body, now() - k.ago::interval
from (values
  ('d9000000-0000-4000-8000-000000000001', 'd5100000-0000-4000-8000-000000000001', null, 'd0000000-0000-4000-8000-000000000011', 'Felicitări! Abia aștept să o citesc, mai ales povestirea cu peronul.', '90 minutes'),
  ('d9000000-0000-4000-8000-000000000002', 'd5100000-0000-4000-8000-000000000001', 'd9000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000031', 'Mulțumesc, Mihai! Sper să-ți placă.', '60 minutes'),
  ('d9000000-0000-4000-8000-000000000003', 'd5100000-0000-4000-8000-000000000001', null, 'd0000000-0000-4000-8000-000000000032', 'Cele mai bune povestiri sunt despre cei care rămân. Succes!', '75 minutes'),
  ('d9000000-0000-4000-8000-000000000004', 'd5100000-0000-4000-8000-000000000002', null, 'd0000000-0000-4000-8000-000000000023', 'Subiect excelent. Eu aș alege bucătăria.', '2 days'),
  ('d9000000-0000-4000-8000-000000000005', 'd5100000-0000-4000-8000-000000000003', null, 'd0000000-0000-4000-8000-000000000024', 'Versul despre prima iarnă m-a prins. Ai tot dreptul să-l fi păstrat.', '4 hours'),
  ('d9000000-0000-4000-8000-000000000006', 'd5100000-0000-4000-8000-000000000003', null, 'd0000000-0000-4000-8000-000000000041', 'Ne bucurăm să vă avem în numărul de primăvară.', '3 hours'),
  ('d9000000-0000-4000-8000-000000000007', 'd5100000-0000-4000-8000-000000000004', null, 'd0000000-0000-4000-8000-000000000021', 'Se potrivește și la proză: gata e când nu mai ai ce tăia.', '30 hours'),
  ('d9000000-0000-4000-8000-000000000008', 'd5100000-0000-4000-8000-000000000005', null, 'd0000000-0000-4000-8000-000000000011', 'Un ponton lângă Sulina, ce loc de scris! Am comandat deja cartea.', '8 hours'),
  ('d9000000-0000-4000-8000-000000000009', 'd5100000-0000-4000-8000-000000000005', 'd9000000-0000-4000-8000-000000000008', 'd0000000-0000-4000-8000-000000000033', 'Să ne spui cum ți s-a părut finalul!', '7 hours'),
  ('d9000000-0000-4000-8000-000000000010', 'd5100000-0000-4000-8000-000000000006', null, 'd0000000-0000-4000-8000-000000000034', 'Eu spun „lumea construită”, deși nici asta nu sună grozav.', '3 days'),
  ('d9000000-0000-4000-8000-000000000011', 'd5100000-0000-4000-8000-000000000007', null, 'd0000000-0000-4000-8000-000000000022', 'Mi s-a întâmplat exact așa cu „Pe culmile disperării”.', '20 hours'),
  ('d9000000-0000-4000-8000-000000000012', 'd5100000-0000-4000-8000-000000000008', null, 'd0000000-0000-4000-8000-000000000043', 'O recitire după douăzeci de ani e aproape o altă carte, adevărat.', '5 days')
) k (id, content_id, parent_id, account_id, body, ago)
join public.contents c on c.id = k.content_id::uuid
on conflict do nothing;

-- Mihai Dobre already has the demo discovery in his collection, so his Discoveries list is not empty.
insert into public.discovery_unlocks (discovery_id, user_id, variant_version_id)
select 'd7000000-0000-4000-8000-000000000009', u.id, 'd7200000-0000-4000-8000-000000000009'
from auth.users u where u.id = 'd0000000-0000-4000-8000-000000000011'
on conflict do nothing;

-- The optional city on each demo profile.
update public.profiles p set location = c.city
from (values
  ('d0000000-0000-4000-8000-000000000031'::uuid, 'Cluj-Napoca, România'), ('d0000000-0000-4000-8000-000000000032', 'Iași, România'),
  ('d0000000-0000-4000-8000-000000000033', 'Tulcea, România'), ('d0000000-0000-4000-8000-000000000034', 'Brașov, România')
) c (id, city) where p.id = c.id;
update public.publishers p set location = c.city
from (values
  ('d0000000-0000-4000-8000-000000000041'::uuid, 'București, România'), ('d0000000-0000-4000-8000-000000000042', 'Cluj-Napoca, România'),
  ('d0000000-0000-4000-8000-000000000043', 'Sibiu, România'), ('d0000000-0000-4000-8000-000000000044', 'Timișoara, România')
) c (id, city) where p.id = c.id;
