begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Ana is a writer, Radu a reader, Pagina a publication.
insert into auth.users (id, email, raw_user_meta_data) values
  ('81000000-0000-0000-0000-000000000001', 'look-ana@test.local', '{"display_name": "Ana"}'),
  ('81000000-0000-0000-0000-000000000002', 'look-radu@test.local', '{"display_name": "Radu"}'),
  ('81000000-0000-0000-0000-000000000003', 'look-pagina@test.local',
   '{"display_name": "Pagina", "account_kind": "publisher", "publisher_kind": "publishing_house"}');

set local role authenticated;

-- Everyone chooses their own backdrop: readers, writers and publications alike.
set local request.jwt.claims to '{"sub": "81000000-0000-0000-0000-000000000001", "role": "authenticated"}';
select lives_ok(
  $$ update public.profiles set backdrop = 'stars' where id = '81000000-0000-0000-0000-000000000001' $$,
  'a writer chooses a backdrop'
);
select throws_ok(
  $$ update public.profiles set backdrop = 'neon' where id = '81000000-0000-0000-0000-000000000001' $$,
  '23514', null, 'only the drawn backdrops are accepted'
);
select lives_ok(
  $$ update public.profiles set backdrop = null where id = '81000000-0000-0000-0000-000000000001' $$,
  'a backdrop can be taken off'
);
update public.profiles set backdrop = 'leaves' where id = '81000000-0000-0000-0000-000000000001';

set local request.jwt.claims to '{"sub": "81000000-0000-0000-0000-000000000002", "role": "authenticated"}';
update public.profiles set backdrop = 'books' where id = '81000000-0000-0000-0000-000000000002';
select is(
  (select backdrop from public.profiles where id = '81000000-0000-0000-0000-000000000002'), 'books', 'a reader chooses a backdrop'
);

-- Nobody changes someone else's: the update matches no row.
update public.profiles set backdrop = 'waves' where id = '81000000-0000-0000-0000-000000000001';
select is(
  (select backdrop from public.profiles where id = '81000000-0000-0000-0000-000000000001'), 'leaves', 'another account cannot change it'
);

set local request.jwt.claims to '{"sub": "81000000-0000-0000-0000-000000000003", "role": "authenticated"}';
update public.publishers set backdrop = 'endpaper' where id = '81000000-0000-0000-0000-000000000003';
select is(
  (select backdrop from public.publishers where id = '81000000-0000-0000-0000-000000000003'), 'endpaper', 'a publication chooses a backdrop'
);
select throws_ok(
  $$ update public.publishers set backdrop = 'neon' where id = '81000000-0000-0000-0000-000000000003' $$,
  '23514', null, 'a publication too accepts only the drawn backdrops'
);

-- Visitors read it with the rest of the profile.
set local request.jwt.claims to '{"sub": "81000000-0000-0000-0000-000000000002", "role": "authenticated"}';
select is(
  (select backdrop from public.publishers where id = '81000000-0000-0000-0000-000000000003'), 'endpaper', 'a visitor sees a publication''s backdrop'
);

select * from finish();
rollback;
