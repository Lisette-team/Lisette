-- A profile's optional place: the owner sets and clears it, anyone reads it through get_profile, nobody else writes it.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, raw_user_meta_data) values
 ('d1100000-0000-0000-0000-000000000001', 'w@place.test', '{"display_name":"Writer"}'),
 ('d1100000-0000-0000-0000-000000000002', 'r@place.test', '{"display_name":"Reader"}'),
 ('d1100000-0000-0000-0000-000000000003', 'h@place.test', '{"display_name":"House","account_kind":"publisher","publisher_kind":"publishing_house"}');

set local role authenticated;
set local request.jwt.claims = '{"sub":"d1100000-0000-0000-0000-000000000001","role":"authenticated"}';
select is(public.get_profile('d1100000-0000-0000-0000-000000000001') -> 'location', 'null'::jsonb, 'a new profile has no place');
select lives_ok($$update public.profiles set location = 'Timișoara, România' where id = 'd1100000-0000-0000-0000-000000000001'$$, 'the owner sets a place');
select throws_ok($$update public.profiles set location = repeat('a', 121) where id = 'd1100000-0000-0000-0000-000000000001'$$, '23514', null, 'a place over 120 characters is refused');
select throws_ok($$update public.profiles set location = '' where id = 'd1100000-0000-0000-0000-000000000001'$$, '23514', null, 'and an empty one: clearing is null');

set local request.jwt.claims = '{"sub":"d1100000-0000-0000-0000-000000000002","role":"authenticated"}';
select is(public.get_profile('d1100000-0000-0000-0000-000000000001') ->> 'location', 'Timișoara, România', 'another account reads it on the profile');
update public.profiles set location = 'Sibiu, România' where id = 'd1100000-0000-0000-0000-000000000001';
select is(public.get_profile('d1100000-0000-0000-0000-000000000001') ->> 'location', 'Timișoara, România', 'but cannot change it');

set local request.jwt.claims = '{"sub":"d1100000-0000-0000-0000-000000000003","role":"authenticated"}';
select lives_ok($$update public.publishers set location = 'Cluj-Napoca, România' where id = 'd1100000-0000-0000-0000-000000000003'$$, 'a publication sets its place');
select is(public.get_profile('d1100000-0000-0000-0000-000000000003') -> 'publisher' ->> 'location', 'Cluj-Napoca, România', 'and its profile shows it');
select lives_ok($$update public.publishers set location = null where id = 'd1100000-0000-0000-0000-000000000003'$$, 'and takes it off');

select * from finish();
rollback;
