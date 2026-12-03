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
