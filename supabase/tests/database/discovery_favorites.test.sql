-- 05.2 discovery_favorites: only an unlocked discovery can be a favourite, each reader's own, with no direct access.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, raw_user_meta_data) values
 ('f1000000-0000-0000-0000-000000000001', 'w@fav.test', '{"display_name":"Writer"}'),
 ('f1000000-0000-0000-0000-000000000002', 'r@fav.test', '{"display_name":"Reader"}'),
 ('f1000000-0000-0000-0000-000000000003', 'q@fav.test', '{"display_name":"Other reader"}');
insert into public.discoveries (id, creator_id, title, location) values
 ('f2000000-0000-0000-0000-000000000001', 'f1000000-0000-0000-0000-000000000001', 'Opened', 'SRID=4326;POINT(26.1 44.4)'),
 ('f2000000-0000-0000-0000-000000000002', 'f1000000-0000-0000-0000-000000000001', 'Not opened', 'SRID=4326;POINT(26.2 44.5)');
insert into public.discovery_variants (id, discovery_id) values
 ('f3000000-0000-0000-0000-000000000001', 'f2000000-0000-0000-0000-000000000001');
insert into public.discovery_variant_versions (id, variant_id, body) values
 ('f4000000-0000-0000-0000-000000000001', 'f3000000-0000-0000-0000-000000000001', '<p>Hello</p>');
insert into public.discovery_unlocks (discovery_id, user_id, variant_version_id) values
 ('f2000000-0000-0000-0000-000000000001', 'f1000000-0000-0000-0000-000000000002', 'f4000000-0000-0000-0000-000000000001');
insert into public.blocks (blocker_id, blocked_id) values
 ('f1000000-0000-0000-0000-000000000001', 'f1000000-0000-0000-0000-000000000003');

set local role authenticated;
set local request.jwt.claims = '{"sub":"f1000000-0000-0000-0000-000000000001","role":"authenticated"}';
select results_eq(
  $$select title from public.discoveries where creator_id = auth.uid() order by title$$,
  $$values ('Not opened'::text), ('Opened'::text)$$,
  'the creator can read their own discovery summaries before anyone unlocks them'
);

set local request.jwt.claims = '{"sub":"f1000000-0000-0000-0000-000000000002","role":"authenticated"}';
select is((select favorite from public.my_discoveries() where id = 'f2000000-0000-0000-0000-000000000001'), false, 'a discovery starts as no favourite');
select lives_ok($$select public.set_discovery_favorite('f2000000-0000-0000-0000-000000000001', true)$$, 'an unlocked discovery can be a favourite');
select lives_ok($$select public.set_discovery_favorite('f2000000-0000-0000-0000-000000000001', true)$$, 'doing it twice is harmless');
select is((select favorite from public.my_discoveries() where id = 'f2000000-0000-0000-0000-000000000001'), true, 'the collection says so');
select throws_ok($$select public.set_discovery_favorite('f2000000-0000-0000-0000-000000000002', true)$$, '42501', null, 'one never opened cannot be');
select is((select count(*) from public.discovery_favorites), 0::bigint, 'the table shows nothing directly, even your own favourites');

set local request.jwt.claims = '{"sub":"f1000000-0000-0000-0000-000000000003","role":"authenticated"}';
select is((select count(*) from public.discoveries where creator_id = 'f1000000-0000-0000-0000-000000000001'), 0::bigint, 'a blocked account cannot read discovery summaries');
select throws_ok($$select public.set_discovery_favorite('f2000000-0000-0000-0000-000000000001', true)$$, '42501', null, 'a stranger who never opened it cannot');

set local request.jwt.claims = '{"sub":"f1000000-0000-0000-0000-000000000002","role":"authenticated"}';
select lives_ok($$select public.set_discovery_favorite('f2000000-0000-0000-0000-000000000001', false)$$, 'a favourite can be removed');
select is((select favorite from public.my_discoveries() where id = 'f2000000-0000-0000-0000-000000000001'), false, 'and the collection says so');

select * from finish();
rollback;
