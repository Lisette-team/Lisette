begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

-- A person, an admin (added by setup) and two publications: one confirmed its email, one did not.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('a1111111-1111-1111-1111-111111111111', 'g2-person@test.local', '{"display_name": "Persoana"}', now()),
  ('a3333333-3333-3333-3333-333333333333', 'g2-admin@test.local', '{"display_name": "Admin"}', now()),
  ('a2222222-2222-2222-2222-222222222222', 'g2-revista@test.local',
   '{"display_name": "Revista G2", "account_kind": "publisher", "publisher_kind": "literary_magazine"}', now()),
  ('a4444444-4444-4444-4444-444444444444', 'g2-editura@test.local',
   '{"display_name": "Editura G2", "account_kind": "publisher", "publisher_kind": "publishing_house"}', null);
insert into public.admins (user_id) values ('a3333333-3333-3333-3333-333333333333');

select ok(
  not has_function_privilege('anon', 'public.publisher_requests()', 'execute'),
  'signed-out clients cannot call publisher_requests'
);

set local role authenticated;

set local request.jwt.claims to '{"sub": "a1111111-1111-1111-1111-111111111111", "role": "authenticated"}';
select throws_ok(
  $$ select * from public.publisher_requests() $$,
  '42501', null, 'a person who is not an admin cannot list requests or their emails'
);

set local request.jwt.claims to '{"sub": "a2222222-2222-2222-2222-222222222222", "role": "authenticated"}';
select throws_ok(
  $$ select * from public.publisher_requests() $$,
  '42501', null, 'a publication cannot list requests, not even its own'
);

set local request.jwt.claims to '{"sub": "a3333333-3333-3333-3333-333333333333", "role": "authenticated"}';
select results_eq(
  $$ select name, kind::text, email, email_confirmed from public.publisher_requests()
     where id in ('a2222222-2222-2222-2222-222222222222', 'a4444444-4444-4444-4444-444444444444')
     order by name $$,
  $$ values ('Editura G2', 'publishing_house', 'g2-editura@test.local', false),
            ('Revista G2', 'literary_magazine', 'g2-revista@test.local', true) $$,
  'an admin sees pending requests with the login email and whether it is confirmed'
);

select lives_ok(
  $$ select public.approve_publisher('a2222222-2222-2222-2222-222222222222', 'official_email') $$,
  'an admin approves a listed request'
);
select lives_ok(
  $$ select public.reject_publisher('a4444444-4444-4444-4444-444444444444') $$,
  'an admin rejects a listed request'
);
select is(
  (select count(*) from public.publisher_requests()
   where id in ('a2222222-2222-2222-2222-222222222222', 'a4444444-4444-4444-4444-444444444444')),
  0::bigint,
  'decided requests leave the list'
);

select * from finish();
rollback;
