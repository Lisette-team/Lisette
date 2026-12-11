begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Pagina is a publication, Radu a reader, Revista another publication.
insert into auth.users (id, email, raw_user_meta_data) values
  ('82000000-0000-0000-0000-000000000001', 'banner-pagina@test.local',
   '{"display_name": "Pagina", "account_kind": "publisher", "publisher_kind": "publishing_house"}'),
  ('82000000-0000-0000-0000-000000000002', 'banner-radu@test.local', '{"display_name": "Radu"}'),
  ('82000000-0000-0000-0000-000000000003', 'banner-revista@test.local',
   '{"display_name": "Revista", "account_kind": "publisher", "publisher_kind": "literary_magazine"}');

set local role authenticated;

set local request.jwt.claims to '{"sub": "82000000-0000-0000-0000-000000000001", "role": "authenticated"}';
select lives_ok(
  $$ update public.publishers set banner_path = '82000000-0000-0000-0000-000000000001/banners/1.jpg'
     where id = '82000000-0000-0000-0000-000000000001' $$,
  'a publication sets a banner from its own folder'
);
select throws_ok(
  $$ update public.publishers set banner_path = '82000000-0000-0000-0000-000000000003/banners/1.jpg'
     where id = '82000000-0000-0000-0000-000000000001' $$,
  '23514', null, 'a banner must come from the publication''s own folder'
);
select lives_ok(
  $$ update public.publishers set banner_path = null where id = '82000000-0000-0000-0000-000000000001' $$,
  'the banner can be removed'
);
update public.publishers set banner_path = '82000000-0000-0000-0000-000000000001/banners/1.jpg'
  where id = '82000000-0000-0000-0000-000000000001';

-- Visitors see it; nobody else changes it.
set local request.jwt.claims to '{"sub": "82000000-0000-0000-0000-000000000002", "role": "authenticated"}';
select is(
  (select banner_path from public.publishers where id = '82000000-0000-0000-0000-000000000001'),
  '82000000-0000-0000-0000-000000000001/banners/1.jpg', 'a visitor sees the banner'
);
set local request.jwt.claims to '{"sub": "82000000-0000-0000-0000-000000000003", "role": "authenticated"}';
update public.publishers set banner_path = null where id = '82000000-0000-0000-0000-000000000001';
select is(
  (select banner_path from public.publishers where id = '82000000-0000-0000-0000-000000000001'),
  '82000000-0000-0000-0000-000000000001/banners/1.jpg', 'another publication cannot change it'
);

select * from finish();
rollback;
