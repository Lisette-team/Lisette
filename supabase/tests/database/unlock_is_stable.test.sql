-- 05.2 unlock_is_stable: who creates, what leaks, the unlock thresholds, a stable random variant, removal and picked excerpts.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, raw_user_meta_data) values
 ('d1000000-0000-0000-0000-000000000001', 'w@disc.test', '{"display_name":"Writer"}'),
 ('d1000000-0000-0000-0000-000000000002', 'r@disc.test', '{"display_name":"Reader"}'),
 ('d1000000-0000-0000-0000-000000000003', 'q@disc.test', '{"display_name":"Second reader"}'),
 ('d1000000-0000-0000-0000-000000000004', 'b@disc.test', '{"display_name":"House","account_kind":"publisher","publisher_kind":"publishing_house"}'),
 ('d1000000-0000-0000-0000-000000000005', 'x@disc.test', '{"display_name":"Blocked"}'),
 ('d1000000-0000-0000-0000-000000000006', 'n@disc.test', '{"display_name":"Newcomer"}');
update public.profiles set author_enabled = true where id = 'd1000000-0000-0000-0000-000000000001';
insert into public.blocks (blocker_id, blocked_id) values ('d1000000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-000000000005');
insert into public.works (id, title, source, owner_id, visibility, is_published) values
 ('d2000000-0000-0000-0000-000000000001', 'Public book', 'author', 'd1000000-0000-0000-0000-000000000001', 'public', true);
insert into storage.objects (bucket_id, name) values
 ('discovery-assets', 'd1000000-0000-0000-0000-000000000001/discoveries/x.jpg'),
 ('discovery-assets', 'd1000000-0000-0000-0000-000000000002/discoveries/y.jpg');
insert into public.contents (id, kind, account_id, work_id) values
 ('d3000000-0000-0000-0000-000000000001', 'excerpt', 'd1000000-0000-0000-0000-000000000001', 'd2000000-0000-0000-0000-000000000001'),
 ('d3000000-0000-0000-0000-000000000002', 'excerpt', 'd1000000-0000-0000-0000-000000000001', 'd2000000-0000-0000-0000-000000000001');
insert into public.excerpts (content_id, share_kind, source, audience) values
 ('d3000000-0000-0000-0000-000000000001', 'excerpt', 'own_work', 'public'),
 ('d3000000-0000-0000-0000-000000000002', 'excerpt', 'own_work', 'followers');
insert into public.text_versions (id, excerpt_id, body, sha256) values
 ('d4000000-0000-0000-0000-000000000001', 'd3000000-0000-0000-0000-000000000001', '<p>Public excerpt</p>', repeat('a', 64)),
 ('d4000000-0000-0000-0000-000000000002', 'd3000000-0000-0000-0000-000000000002', '<p>Followers excerpt</p>', repeat('b', 64));
update public.excerpts e set published_version_id = v.id from public.text_versions v where v.excerpt_id = e.content_id;

create temporary table ids (name text primary key, id uuid);
grant all on ids to authenticated;

set local role authenticated;

-- Creating
set local request.jwt.claims = '{"sub":"d1000000-0000-0000-0000-000000000002","role":"authenticated"}';
select throws_ok($$select public.save_discovery('{"title":"T","hint":"h","lat":44.4268,"lng":26.1025,"variants":[{"body":"x","imagePaths":[],"active":true}]}')$$,
  '42501', null, 'a reader cannot create a discovery');

set local request.jwt.claims = '{"sub":"d1000000-0000-0000-0000-000000000001","role":"authenticated"}';
select throws_ok($$select public.save_discovery('{"title":"T","hint":"h","lat":44.4268,"lng":26.1025,"variants":[{"body":null,"imagePaths":[],"active":true}]}')$$,
  '22023', null, 'save_discovery refuses a version with neither text nor image');
select throws_ok($$select public.save_discovery(jsonb_build_object('title', repeat('a', 121), 'hint', 'h', 'lat', 44.4268, 'lng', 26.1025, 'variants', jsonb_build_array(jsonb_build_object('body', 'x', 'imagePaths', jsonb_build_array(), 'active', true))))$$,
  '22023', null, 'save_discovery refuses a title over 120 characters');
select throws_ok($$select public.save_discovery(jsonb_build_object('title', 'T', 'hint', repeat('a', 301), 'lat', 44.4268, 'lng', 26.1025, 'variants', jsonb_build_array(jsonb_build_object('body', 'x', 'imagePaths', jsonb_build_array(), 'active', true))))$$,
  '22023', null, 'save_discovery refuses a hint over 300 characters');
select throws_ok($$select public.save_discovery('{"title":"T","hint":"h","lat":44.4268,"lng":26.1025,"variants":[{"body":null,"imagePaths":["d1000000-0000-0000-0000-000000000002/discoveries/y.jpg"],"active":true}]}')$$,
  '22023', null, 'save_discovery refuses an image outside the creator folder');
select throws_ok($$select public.save_discovery('{"title":"T","hint":"h","lat":44.4268,"lng":26.1025,"variants":[{"body":"x","imagePaths":[],"active":false}]}')$$,
  '22023', null, 'save_discovery needs one active variant');

insert into ids select 'd', public.save_discovery('{"title":"Under the bridge","hint":"Where the water changes voice","lat":44.4268,"lng":26.1025,"workId":"d2000000-0000-0000-0000-000000000001","variants":[{"body":"<p>First secret</p>","imagePaths":[],"active":true},{"body":"<p>Second secret</p>","imagePaths":["d1000000-0000-0000-0000-000000000001/discoveries/x.jpg"],"active":true}]}');
select ok((select id from ids where name = 'd') is not null, 'a writer creates a discovery');

set local request.jwt.claims = '{"sub":"d1000000-0000-0000-0000-000000000004","role":"authenticated"}';
insert into ids select 'pub', public.save_discovery('{"title":"House note","hint":"Near the door","lat":44.43,"lng":26.10,"variants":[{"body":"<p>Hello</p>","imagePaths":[],"active":true}]}');
select ok((select id from ids where name = 'pub') is not null, 'a publication can create a discovery');

-- Nothing leaks before unlocking
set local request.jwt.claims = '{"sub":"d1000000-0000-0000-0000-000000000002","role":"authenticated"}';
select ok(position('secret' in public.discovery_preview((select id from ids where name = 'd'))::text) = 0
  and position('discovery-assets' in public.discovery_preview((select id from ids where name = 'd'))::text) = 0, 'the preview exposes no text or image path');
select is(public.discovery_preview((select id from ids where name = 'd'))->>'unlockAnywhere', 'false', 'an ordinary discovery needs the place');
select is(public.discovery_content((select id from ids where name = 'd')), null, 'content is null before unlocking');
select is((select count(*)::int from public.discovery_variant_versions), 0, 'a reader cannot select variant versions');
select is((select count(*)::int from public.map_items() where kind = 'discovery' and id = (select id from ids where name = 'd') and hint = 'Where the water changes voice' and not unlocked), 1,
  'map_items shows the discovery with its hint');

-- Thresholds
select throws_ok($$select public.unlock_discovery((select id from ids where name = 'd'), 44.4283, 26.1025, 10, now())$$, '22023', 'too_far', 'outside the radius there is no unlock');
select throws_ok($$select public.unlock_discovery((select id from ids where name = 'd'), 44.4268, 26.1025, 80, now())$$, '22023', 'inaccurate', 'a coarse fix is refused');
select throws_ok($$select public.unlock_discovery((select id from ids where name = 'd'), 44.4268, 26.1025, 10, now() - interval '2 minutes')$$, '22023', 'stale', 'an old fix is refused');
select is((select count(*)::int from public.my_discoveries()), 0, 'refusals leave no row');

-- Stable assignment
insert into ids select 'r_variant', (public.unlock_discovery((select id from ids where name = 'd'), 44.42707, 26.1025, 10, now())->>'variantVersionId')::uuid;
select is((public.unlock_discovery((select id from ids where name = 'd'), 44.4268, 26.1025, 10, now())->>'variantVersionId')::uuid, (select id from ids where name = 'r_variant'), 'unlocking again returns the same variant');
select is((select count(*)::int from public.my_discoveries()), 1, 'one unlock row');

set local request.jwt.claims = '{"sub":"d1000000-0000-0000-0000-000000000003","role":"authenticated"}';
select is((select count(distinct r)::int from (select public.unlock_discovery((select id from ids where name = 'd'), 44.4268, 26.1025, 10, now()) r from generate_series(1, 2)) s), 1,
  'two unlocks at once give the same variant');
select is((select count(*)::int from public.my_discoveries()), 1, 'and one row');

-- A later edit does not change what a reader got
set local request.jwt.claims = '{"sub":"d1000000-0000-0000-0000-000000000001","role":"authenticated"}';
reset role;
select set_config('app.old_body', (select vv.body from public.discovery_unlocks u join public.discovery_variant_versions vv on vv.id = u.variant_version_id
  where u.user_id = 'd1000000-0000-0000-0000-000000000002'), true);
select set_config('app.old_variant', (select vv.variant_id::text from public.discovery_unlocks u join public.discovery_variant_versions vv on vv.id = u.variant_version_id
  where u.user_id = 'd1000000-0000-0000-0000-000000000002'), true);
select set_config('app.other_variant', (select dv.id::text from public.discovery_variants dv where dv.discovery_id = (select id from ids where name = 'd') and dv.id::text <> current_setting('app.old_variant')), true);
set local role authenticated;
select public.save_discovery(jsonb_build_object('id', (select id from ids where name = 'd'), 'title', 'Under the bridge', 'hint', 'Where the water changes voice', 'lat', 44.4268, 'lng', 26.1025,
  'variants', jsonb_build_array(
    jsonb_build_object('id', current_setting('app.old_variant'), 'body', '<p>Rewritten</p>', 'imagePaths', jsonb_build_array(), 'active', true),
    jsonb_build_object('id', current_setting('app.other_variant'), 'body', '<p>Second secret</p>', 'imagePaths', jsonb_build_array('d1000000-0000-0000-0000-000000000001/discoveries/x.jpg'), 'active', true))));
reset role;
select is((select count(*)::int from public.discovery_variant_versions where variant_id = current_setting('app.old_variant')::uuid), 2, 'an edit adds a version');
set local role authenticated;
set local request.jwt.claims = '{"sub":"d1000000-0000-0000-0000-000000000002","role":"authenticated"}';
select is(public.discovery_content((select id from ids where name = 'd'))->>'body', current_setting('app.old_body'), 'the reader still reads the old text');

-- Inactive variants are never assigned
set local request.jwt.claims = '{"sub":"d1000000-0000-0000-0000-000000000001","role":"authenticated"}';
insert into ids select 'd2', public.save_discovery('{"title":"Two variants","hint":"","lat":44.4268,"lng":26.1025,"variants":[{"body":"<p>Active one</p>","imagePaths":[],"active":true},{"body":"<p>Inactive one</p>","imagePaths":[],"active":false}]}');
set local request.jwt.claims = '{"sub":"d1000000-0000-0000-0000-000000000002","role":"authenticated"}';
select public.unlock_discovery((select id from ids where name = 'd2'), 44.4268, 26.1025, 10, now());
set local request.jwt.claims = '{"sub":"d1000000-0000-0000-0000-000000000003","role":"authenticated"}';
select public.unlock_discovery((select id from ids where name = 'd2'), 44.4268, 26.1025, 10, now());
select is(public.discovery_content((select id from ids where name = 'd2'))->>'body', '<p>Active one</p>', 'an inactive variant is never assigned');

-- Publications do not unlock
set local request.jwt.claims = '{"sub":"d1000000-0000-0000-0000-000000000004","role":"authenticated"}';
select throws_ok($$select public.unlock_discovery((select id from ids where name = 'd'), 44.4268, 26.1025, 10, now())$$, '42501', null, 'a publication cannot unlock');

-- Blocked accounts
set local request.jwt.claims = '{"sub":"d1000000-0000-0000-0000-000000000005","role":"authenticated"}';
select is(public.discovery_preview((select id from ids where name = 'd')), null, 'a blocked account gets no preview');
select is((select count(*)::int from public.map_items() where kind = 'discovery' and creator_id = 'd1000000-0000-0000-0000-000000000001'), 0, 'and no marker');

-- Picked excerpts
set local request.jwt.claims = '{"sub":"d1000000-0000-0000-0000-000000000001","role":"authenticated"}';
select results_eq($$select text_version_id from public.my_public_excerpts()$$, $$values ('d4000000-0000-0000-0000-000000000001'::uuid)$$, 'only published public excerpts are offered');
insert into ids select 'ex', public.save_discovery('{"title":"Excerpt","hint":"","lat":44.4268,"lng":26.1025,"variants":[{"textVersionId":"d4000000-0000-0000-0000-000000000001","body":"ignored","imagePaths":[],"active":true}]}');
select is(public.discovery_content((select id from ids where name = 'ex'))->'variants'->0->>'body', '<p>Public excerpt</p>', 'a picked excerpt is copied unchanged');
select is(public.discovery_content((select id from ids where name = 'ex'))->'variants'->0->>'textVersionId', 'd4000000-0000-0000-0000-000000000001', 'and keeps its source');
select throws_ok($$select public.save_discovery('{"title":"E","hint":"","lat":44.4268,"lng":26.1025,"variants":[{"textVersionId":"d4000000-0000-0000-0000-000000000002","imagePaths":[],"active":true}]}')$$,
  '42501', null, 'a followers-only excerpt cannot be placed');
set local request.jwt.claims = '{"sub":"d1000000-0000-0000-0000-000000000004","role":"authenticated"}';
select throws_ok($$select public.save_discovery('{"title":"E","hint":"","lat":44.4268,"lng":26.1025,"variants":[{"textVersionId":"d4000000-0000-0000-0000-000000000001","imagePaths":[],"active":true}]}')$$,
  '42501', null, 'another account''s excerpt cannot be placed');

-- Stop keeps collections
set local request.jwt.claims = '{"sub":"d1000000-0000-0000-0000-000000000002","role":"authenticated"}';
select throws_ok($$select public.stop_unlocks((select id from ids where name = 'd'))$$, '42501', null, 'only the creator stops unlocks');
set local request.jwt.claims = '{"sub":"d1000000-0000-0000-0000-000000000001","role":"authenticated"}';
select public.stop_unlocks((select id from ids where name = 'd'));
set local request.jwt.claims = '{"sub":"d1000000-0000-0000-0000-000000000006","role":"authenticated"}';
select throws_ok($$select public.unlock_discovery((select id from ids where name = 'd'), 44.4268, 26.1025, 10, now())$$, '22023', 'stopped', 'a new reader gets stopped');
select is((select count(*)::int from public.map_items() where id = (select id from ids where name = 'd')), 0, 'a stopped discovery leaves the map');
set local request.jwt.claims = '{"sub":"d1000000-0000-0000-0000-000000000002","role":"authenticated"}';
select is(public.discovery_content((select id from ids where name = 'd'))->>'unavailable', 'false', 'people who unlocked it still read it');

-- Full removal
set local request.jwt.claims = '{"sub":"d1000000-0000-0000-0000-000000000001","role":"authenticated"}';
select public.remove_discovery((select id from ids where name = 'd'));
set local request.jwt.claims = '{"sub":"d1000000-0000-0000-0000-000000000002","role":"authenticated"}';
select is(public.discovery_content((select id from ids where name = 'd')), '{"unavailable": true}'::jsonb, 'removal returns unavailable');
select is((select removed from public.my_discoveries() where id = (select id from ids where name = 'd')), true, 'the collection row says removed');
set local request.jwt.claims = '{"sub":"d1000000-0000-0000-0000-000000000006","role":"authenticated"}';
select is(public.discovery_preview((select id from ids where name = 'd')), null, 'a stranger gets nothing for a removed discovery');
reset role;
select is((select count(*)::int from public.discovery_variants where discovery_id = (select id from ids where name = 'd')), 2, 'removal keeps the rows');
-- Only this test's own files: the bucket may already hold real ones.
select is((select count(*)::int from storage.objects where bucket_id = 'discovery-assets' and name like 'd1000000-%'), 2, 'and the files');

-- A demo discovery (set by seed data only) opens from anywhere, with no fix at all.
reset role;
insert into public.discoveries (id, creator_id, title, hint, location, unlock_anywhere) values
  ('d5000000-0000-0000-0000-0000000000a1', 'd1000000-0000-0000-0000-000000000001', 'Demo', 'Opens anywhere',
   extensions.st_setsrid(extensions.st_makepoint(26.1025, 44.4268), 4326)::extensions.geography, true);
insert into public.discovery_variants (id, discovery_id, active) values ('d5100000-0000-0000-0000-0000000000a1', 'd5000000-0000-0000-0000-0000000000a1', true);
insert into public.discovery_variant_versions (id, variant_id, body) values ('d5200000-0000-0000-0000-0000000000a1', 'd5100000-0000-0000-0000-0000000000a1', '<p>Shown in a demo</p>');
update public.discovery_variants set current_version_id = 'd5200000-0000-0000-0000-0000000000a1' where id = 'd5100000-0000-0000-0000-0000000000a1';
set local role authenticated;
set local request.jwt.claims = '{"sub":"d1000000-0000-0000-0000-000000000006","role":"authenticated"}';
select is(public.discovery_preview('d5000000-0000-0000-0000-0000000000a1')->>'unlockAnywhere', 'true', 'the preview says a demo discovery opens from anywhere');
select lives_ok($$select public.unlock_discovery('d5000000-0000-0000-0000-0000000000a1', 0, 0, 9999, now() - interval '1 day')$$, 'it opens far away, with a coarse and old fix');
select is((select count(*)::int from public.my_discoveries() where id = 'd5000000-0000-0000-0000-0000000000a1'), 1, 'and it is in the collection');

select * from finish();
rollback;
