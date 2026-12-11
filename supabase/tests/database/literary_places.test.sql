-- 05.3 literary_places: read through literary_places() only, hidden places stay out, the source id is unique.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, raw_user_meta_data) values
 ('e3000000-0000-0000-0000-000000000001', 'r@places.test', '{"display_name":"Reader"}');

insert into public.literary_places (source, source_id, name, kind, location, address, city, confidence, source_version, license, hidden_at) values
 ('overture', 'a', 'Cafeneaua A', 'cafe', 'SRID=4326;POINT(21.2312 45.7329)', 'Strada Salcâmilor 37', 'Timișoara', 0.52, '2026-11-18.0', 'CDLA-Permissive-2.0', null),
 ('overture', 'b', 'Librăria B', 'bookshop', 'SRID=4326;POINT(21.2 45.75)', null, 'Timișoara', 0.9, '2026-11-18.0', 'CDLA-Permissive-2.0', null),
 ('overture', 'c', 'Ascunsă', 'library', 'SRID=4326;POINT(21.21 45.74)', null, 'Timișoara', 0.9, '2026-11-18.0', 'CDLA-Permissive-2.0', now());

select throws_ok($$insert into public.literary_places (source, source_id, name, kind, location, source_version, license)
  values ('overture', 'a', 'Dublură', 'cafe', 'SRID=4326;POINT(21 45)', 'v', 'l')$$, '23505', null, 'one row per source id');
select throws_ok($$insert into public.literary_places (source, source_id, name, kind, location, source_version, license)
  values ('overture', 'd', '  ', 'cafe', 'SRID=4326;POINT(21 45)', 'v', 'l')$$, '23514', null, 'a name is required');

set local role authenticated;
set local request.jwt.claims = '{"sub":"e3000000-0000-0000-0000-000000000001","role":"authenticated"}';
select is((select count(*) from public.literary_places() where name in ('Cafeneaua A', 'Librăria B', 'Ascunsă')), 2::bigint, 'a signed-in person sees the places that are not hidden');
select is((select address from public.literary_places() where name = 'Cafeneaua A'), 'Strada Salcâmilor 37', 'the address comes with the place');
select is((select lat from public.literary_places() where name = 'Cafeneaua A')::numeric, 45.7329, 'latitude');
select is((select lng from public.literary_places() where name = 'Cafeneaua A')::numeric, 21.2312, 'longitude');
select throws_ok($$select * from public.literary_places limit 1$$, '42501', null, 'the table itself is not readable by clients');
select throws_ok($$insert into public.literary_places (source, source_id, name, kind, location, source_version, license)
  values ('overture', 'e', 'X', 'cafe', 'SRID=4326;POINT(21 45)', 'v', 'l')$$, '42501', null, 'clients cannot write places');

set local role anon;
select throws_ok($$select * from public.literary_places()$$, '42501', null, 'signed-out visitors cannot read places');

select * from finish();
rollback;
