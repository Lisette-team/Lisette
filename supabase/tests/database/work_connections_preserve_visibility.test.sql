begin;
create extension if not exists pgtap with schema extensions;
select plan(46);
insert into auth.users (id,email,raw_user_meta_data) values
 ('11111111-1111-1111-1111-111111111111','writer@book.test','{"display_name":"Writer"}'),
 ('22222222-2222-2222-2222-222222222222','reader@book.test','{"display_name":"Reader"}'),
 ('33333333-3333-3333-3333-333333333333','publisher@book.test','{"display_name":"Publisher","account_kind":"publisher","publisher_kind":"publishing_house"}');
update public.publishers set approval_status='approved' where id='33333333-3333-3333-3333-333333333333';
insert into public.works(id,title,source,owner_id,visibility,is_published) values
 ('aaaaaaaa-0000-0000-0000-000000000001','Public','author','11111111-1111-1111-1111-111111111111','public',true),
 ('aaaaaaaa-0000-0000-0000-000000000002','Private','author','11111111-1111-1111-1111-111111111111','private',false),
 ('aaaaaaaa-0000-0000-0000-000000000003','Catalogue','manual',null,'public',true);
insert into public.work_authors values
 ('aaaaaaaa-0000-0000-0000-000000000001','11111111-1111-1111-1111-111111111111','confirmed'),
 ('aaaaaaaa-0000-0000-0000-000000000003','11111111-1111-1111-1111-111111111111','pending');
insert into public.work_publishers values ('aaaaaaaa-0000-0000-0000-000000000001','33333333-3333-3333-3333-333333333333','confirmed');
insert into public.library_entries(user_id,work_id,shelf,is_public) values ('22222222-2222-2222-2222-222222222222','aaaaaaaa-0000-0000-0000-000000000001','read',true);
insert into public.contents(id,kind,account_id,work_id) values
 ('bbbbbbbb-0000-0000-0000-000000000001','post','11111111-1111-1111-1111-111111111111','aaaaaaaa-0000-0000-0000-000000000001'),
 ('bbbbbbbb-0000-0000-0000-000000000002','excerpt','11111111-1111-1111-1111-111111111111','aaaaaaaa-0000-0000-0000-000000000001'),
 ('bbbbbbbb-0000-0000-0000-000000000007','post','11111111-1111-1111-1111-111111111111','aaaaaaaa-0000-0000-0000-000000000002'),
 ('bbbbbbbb-0000-0000-0000-000000000008','excerpt','11111111-1111-1111-1111-111111111111','aaaaaaaa-0000-0000-0000-000000000002');
insert into public.posts(content_id,body) values ('bbbbbbbb-0000-0000-0000-000000000001','A post'), ('bbbbbbbb-0000-0000-0000-000000000007','A public post');
insert into public.excerpts(content_id,share_kind,source,audience) values ('bbbbbbbb-0000-0000-0000-000000000002','synopsis','own_work','followers'), ('bbbbbbbb-0000-0000-0000-000000000008','excerpt','own_work','public');
insert into public.text_versions(id,excerpt_id,body,sha256) values ('cccccccc-0000-0000-0000-000000000001','bbbbbbbb-0000-0000-0000-000000000002','Followers only',repeat('a',64)), ('cccccccc-0000-0000-0000-000000000002','bbbbbbbb-0000-0000-0000-000000000008','Published excerpt',repeat('b',64));
update public.excerpts set published_version_id='cccccccc-0000-0000-0000-000000000001' where content_id='bbbbbbbb-0000-0000-0000-000000000002';
update public.excerpts set published_version_id='cccccccc-0000-0000-0000-000000000002' where content_id='bbbbbbbb-0000-0000-0000-000000000008';
insert into public.follows(follower_id,followed_id) values ('22222222-2222-2222-2222-222222222222','11111111-1111-1111-1111-111111111111');
set local role authenticated;
set local request.jwt.claims='{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select lives_ok($$do $test$ begin if public.get_work_connections('aaaaaaaa-0000-0000-0000-000000000002') is not null then raise exception 'private work exposed'; end if; end $test$ $$, 'private work unavailable to others');

select is((select count(*)::integer from public.contents where id='bbbbbbbb-0000-0000-0000-000000000007'),1,'public post for private work is visible');
select is((select count(*)::integer from public.contents where id='bbbbbbbb-0000-0000-0000-000000000008'),1,'public excerpt for private work is visible');
select is(public.post_card('bbbbbbbb-0000-0000-0000-000000000007')->>'body','A public post','public post card is visible');
select is(public.post_card('bbbbbbbb-0000-0000-0000-000000000008')->>'body','Published excerpt','public excerpt card is visible');
select is(public.post_card('bbbbbbbb-0000-0000-0000-000000000007')->>'workTitle','Private','post names its private work');
select is(public.post_card('bbbbbbbb-0000-0000-0000-000000000008')->>'workTitle','Private','excerpt names its private work');
select is(public.post_card('bbbbbbbb-0000-0000-0000-000000000007')->>'workId','aaaaaaaa-0000-0000-0000-000000000002','post retains work id');
select is(public.post_card('bbbbbbbb-0000-0000-0000-000000000008')->>'workId','aaaaaaaa-0000-0000-0000-000000000002','excerpt retains work id');
select is((public.post_card('bbbbbbbb-0000-0000-0000-000000000007')->>'workPageVisible')::boolean,false,'private work page is not linked from post');
select is((public.post_card('bbbbbbbb-0000-0000-0000-000000000008')->>'workPageVisible')::boolean,false,'private work page is not linked from excerpt');
select is(public.get_work_connections('aaaaaaaa-0000-0000-0000-000000000002'),null,'private work page remains unavailable');

select lives_ok($$do $test$ declare j jsonb; begin j:=public.get_work_connections('aaaaaaaa-0000-0000-0000-000000000001'); if jsonb_array_length(j->'authors')<>1 or jsonb_array_length(j->'publishers')<>1 or j->'events'<>'[]'::jsonb then raise exception 'incorrect links'; end if; end $test$ $$, 'confirmed links and empty events');
select lives_ok($$do $test$ begin if public.get_work_connections('aaaaaaaa-0000-0000-0000-000000000003')->'authors'<>'[]'::jsonb then raise exception 'pending link exposed'; end if; end $test$ $$, 'pending link absent');
select is((public.get_work_connections('aaaaaaaa-0000-0000-0000-000000000003')->'work'->>'isOwner')::boolean,false,'catalogue work reports a false owner flag');
select throws_ok($$select public.update_work_page('aaaaaaaa-0000-0000-0000-000000000001','No')$$,'42501',null,'non-owner cannot edit');
select throws_ok($$select public.publisher_authors()$$,'42501',null,'non-publisher refused');
set local request.jwt.claims='{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select lives_ok($$do $test$ begin if public.get_work_connections('aaaaaaaa-0000-0000-0000-000000000002') is null then raise exception 'owner denied'; end if; end $test$ $$, 'owner can see private work');
select lives_ok($$select public.update_work_page('aaaaaaaa-0000-0000-0000-000000000001','  Description  ')$$,'owner updates description');
select throws_ok($$select public.update_work_page('aaaaaaaa-0000-0000-0000-000000000001',repeat('x',2001))$$,'22001',null,'description limit enforced');
select throws_ok($$select public.set_work_cover('aaaaaaaa-0000-0000-0000-000000000001','other/missing.jpg')$$,'42501',null,'foreign cover refused');
select throws_ok($$select public.set_work_visibility('aaaaaaaa-0000-0000-0000-000000000003','private')$$,'P0002',null,'catalogue edit refused');
select lives_ok($$select public.set_work_visibility('aaaaaaaa-0000-0000-0000-000000000001','private'); select public.set_work_visibility('aaaaaaaa-0000-0000-0000-000000000001','public')$$,'visibility round trips');
set local request.jwt.claims='{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}';
select lives_ok($$do $test$ begin if jsonb_array_length(public.publisher_authors())<>1 then raise exception 'confirmed author missing'; end if; end $test$ $$,'publisher lists confirmed author');
set local request.jwt.claims='{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select public.set_work_visibility('aaaaaaaa-0000-0000-0000-000000000001','private');
set local request.jwt.claims='{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}';
select is((select count(*)::int from public.library_entries where work_id='aaaaaaaa-0000-0000-0000-000000000001'),0,'other viewers cannot see an entry for a private work');
set local request.jwt.claims='{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select is((select count(*)::int from public.library_entries where work_id='aaaaaaaa-0000-0000-0000-000000000001'),1,'the library entry is retained for its owner');
select is((select count(*)::integer from public.contents where id='bbbbbbbb-0000-0000-0000-000000000001'),1,'post remains visible when linked work becomes private');
select is(public.get_post('bbbbbbbb-0000-0000-0000-000000000001')->>'body','A post','post remains readable when linked work becomes private');
select is(public.get_post('bbbbbbbb-0000-0000-0000-000000000001')->>'workTitle','Public','post retains title when work becomes private');
select is(public.get_post('bbbbbbbb-0000-0000-0000-000000000001')->>'workId','aaaaaaaa-0000-0000-0000-000000000001','post retains work id when work becomes private');
set local request.jwt.claims='{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select public.set_work_visibility('aaaaaaaa-0000-0000-0000-000000000001','public');
set local request.jwt.claims='{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select ok(exists(select 1 from jsonb_array_elements(public.get_work_connections('aaaaaaaa-0000-0000-0000-000000000001')->'posts') x where x->>'id'='bbbbbbbb-0000-0000-0000-000000000002'), 'follower sees followers-only synopsis');
set local request.jwt.claims='{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}';
select ok(not exists(select 1 from jsonb_array_elements(public.get_work_connections('aaaaaaaa-0000-0000-0000-000000000001')->'posts') x where x->>'id'='bbbbbbbb-0000-0000-0000-000000000002'), 'non-follower does not see followers-only synopsis');
set local request.jwt.claims='{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select ok(exists(select 1 from jsonb_array_elements(public.get_work_connections('aaaaaaaa-0000-0000-0000-000000000001')->'posts') x where x->>'id'='bbbbbbbb-0000-0000-0000-000000000002'), 'owner sees followers-only synopsis');
select ok(not (public.get_work_connections('aaaaaaaa-0000-0000-0000-000000000001') ? 'excerpts'), 'no separate excerpts key');
set local request.jwt.claims='{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select is((public.get_post('bbbbbbbb-0000-0000-0000-000000000001')->>'workPageVisible')::boolean,true,'public work is linked from a post');
reset role;
insert into public.contents(id,kind,account_id,work_id) values
 ('bbbbbbbb-0000-0000-0000-000000000003','post','22222222-2222-2222-2222-222222222222',null),
 ('bbbbbbbb-0000-0000-0000-000000000004','post','11111111-1111-1111-1111-111111111111','aaaaaaaa-0000-0000-0000-000000000001');
insert into public.posts(content_id,body,reshare_of) values
 ('bbbbbbbb-0000-0000-0000-000000000003','Hidden source',null),
 ('bbbbbbbb-0000-0000-0000-000000000004','Reshare','bbbbbbbb-0000-0000-0000-000000000003');
insert into public.blocks(blocker_id,blocked_id) values ('33333333-3333-3333-3333-333333333333','22222222-2222-2222-2222-222222222222');
insert into public.reactions(account_id,content_id,kind) values ('22222222-2222-2222-2222-222222222222','bbbbbbbb-0000-0000-0000-000000000004','love');
insert into public.comments(content_id,account_id,body) values ('bbbbbbbb-0000-0000-0000-000000000004','22222222-2222-2222-2222-222222222222','Blocked comment');
set local role authenticated;
set local request.jwt.claims='{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}';
select is(public.get_work_connections('aaaaaaaa-0000-0000-0000-000000000001')->'posts'->0->'source','null'::jsonb,'a blocked reshare source stays hidden on the book page');
select is(public.get_work_connections('aaaaaaaa-0000-0000-0000-000000000001')->'posts'->0->'reactions','{}'::jsonb,'blocked reactions are absent from book cards');
select is((public.get_work_connections('aaaaaaaa-0000-0000-0000-000000000001')->'posts'->0->>'commentCount')::integer,0,'blocked comments are absent from book cards');
select is(jsonb_array_length(public.get_work_connections('aaaaaaaa-0000-0000-0000-000000000001')->'posts'),2,'visible posts are returned');
select ok(position('manuscripts/' in public.get_work_connections('aaaaaaaa-0000-0000-0000-000000000001')::text)=0,'no private manuscript path in page output');
select is(jsonb_array_length(public.publisher_authors()),1,'publisher sees only confirmed shared authors');
select public.set_block('11111111-1111-1111-1111-111111111111',true);
select is(jsonb_array_length(public.get_work_connections('aaaaaaaa-0000-0000-0000-000000000001')->'authors'),0,'blocked authors are absent');
select is(jsonb_array_length(public.publisher_authors()),0,'blocked authors are absent from publisher list');
select is(jsonb_array_length(public.get_work_connections('aaaaaaaa-0000-0000-0000-000000000001')->'posts'),0,'blocked authors posts are absent');
set local request.jwt.claims='{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select throws_ok($$select public.set_work_cover('aaaaaaaa-0000-0000-0000-000000000001','11111111-1111-1111-1111-111111111111/missing.jpg')$$,'42501',null,'missing own cover is refused');
reset role;
insert into public.contents(id,kind,account_id,work_id) values
 ('bbbbbbbb-0000-0000-0000-000000000005','post','11111111-1111-1111-1111-111111111111','aaaaaaaa-0000-0000-0000-000000000002'),
 ('bbbbbbbb-0000-0000-0000-000000000006','post','11111111-1111-1111-1111-111111111111','aaaaaaaa-0000-0000-0000-000000000001');
insert into public.posts(content_id,body,reshare_of) values
 ('bbbbbbbb-0000-0000-0000-000000000005','Private source',null),
 ('bbbbbbbb-0000-0000-0000-000000000006','Public reshare','bbbbbbbb-0000-0000-0000-000000000005');
set local role authenticated;
set local request.jwt.claims='{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select is(public.get_work_connections('aaaaaaaa-0000-0000-0000-000000000001')->'posts'->0->'source'->>'workTitle','Private','a visible reshare source names its private work');
select * from finish();
rollback;
