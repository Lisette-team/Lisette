begin;
create extension if not exists pgtap with schema extensions;
select plan(48);
insert into auth.users (id,email,raw_user_meta_data) values
 ('10000000-0000-4000-8000-000000000001','author@reviews.test','{"display_name":"Author"}'),
 ('10000000-0000-4000-8000-000000000002','reader@reviews.test','{"display_name":"Reader"}'),
 ('10000000-0000-4000-8000-000000000003','other@reviews.test','{"display_name":"Other"}'),
 ('10000000-0000-4000-8000-000000000004','publisher@reviews.test','{"display_name":"Publisher","account_kind":"publisher","publisher_kind":"publishing_house"}'),
 ('10000000-0000-4000-8000-000000000005','another@reviews.test','{"display_name":"Another"}');
insert into public.works(id,title,source,owner_id,visibility,is_published) values
 ('a0000000-0000-4000-8000-000000000001','Public','author','10000000-0000-4000-8000-000000000001','public',true),
 ('a0000000-0000-4000-8000-000000000002','Private','author','10000000-0000-4000-8000-000000000001','private',true),
 ('a0000000-0000-4000-8000-000000000003','Draft','author','10000000-0000-4000-8000-000000000001','public',false);
insert into public.work_authors values ('a0000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003','confirmed');
select has_table('public','ratings','ratings exist');
select has_table('public','reviews','reviews exist');
select has_function('public','set_rating',array['uuid','smallint'],'rating write exists');
select has_function('public','upsert_review',array['uuid','text'],'review write exists');
select has_function('public','delete_review',array['uuid'],'review delete exists');
select has_function('public','work_reviews',array['uuid'],'review read exists');
set local role authenticated;
set local request.jwt.claims='{"sub":"10000000-0000-4000-8000-000000000002","role":"authenticated"}';
select lives_ok($$select public.set_rating('a0000000-0000-4000-8000-000000000001',3::smallint)$$,'reader rates');
select lives_ok($$select public.set_rating('a0000000-0000-4000-8000-000000000001',5::smallint)$$,'reader updates rating');
select lives_ok($$select public.upsert_review('a0000000-0000-4000-8000-000000000001','  first  ')$$,'reader reviews');
select lives_ok($$select public.upsert_review('a0000000-0000-4000-8000-000000000001','second')$$,'reader updates review');
select lives_ok($$do $x$ begin if (select count(*) from public.ratings) <> 1 then raise exception 'wrong count'; end if; end $x$ $$,'one rating');
select lives_ok($$do $x$ begin if (select count(*) from public.reviews where work_id='a0000000-0000-4000-8000-000000000001') <> 1 then raise exception 'wrong count'; end if; end $x$ $$,'one review');
select throws_ok($$select public.set_rating('a0000000-0000-4000-8000-000000000001',6::smallint)$$,'22023',null,'rating bounds');
select throws_ok($$select public.set_rating('a0000000-0000-4000-8000-000000000001',0::smallint)$$,'22023',null,'rating lower bound');
select throws_ok($$select public.upsert_review('a0000000-0000-4000-8000-000000000002','no')$$,'42501',null,'private review refused');
select throws_ok($$select public.upsert_review('a0000000-0000-4000-8000-000000000001','  ')$$,'22023',null,'empty review refused');
select throws_ok($$select public.upsert_review('a0000000-0000-4000-8000-000000000001',repeat('x',5001))$$,'22023',null,'long review refused');
select throws_ok($$select public.set_rating('a0000000-0000-4000-8000-000000000002',3::smallint)$$,'42501',null,'private work refused');
select throws_ok($$select public.upsert_review('a0000000-0000-4000-8000-000000000003','no')$$,'42501',null,'draft refused');
select lives_ok($$do $x$ begin if public.work_reviews('a0000000-0000-4000-8000-000000000002') is not null then raise exception 'private work visible'; end if; end $x$ $$,'private page unavailable');
set local request.jwt.claims='{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok($$select public.set_rating('a0000000-0000-4000-8000-000000000001',3::smallint)$$,'42501',null,'owner cannot rate');
select throws_ok($$select public.upsert_review('a0000000-0000-4000-8000-000000000001','no')$$,'42501',null,'owner cannot review');
set local request.jwt.claims='{"sub":"10000000-0000-4000-8000-000000000003","role":"authenticated"}';
select throws_ok($$select public.set_rating('a0000000-0000-4000-8000-000000000001',3::smallint)$$,'42501',null,'confirmed author cannot rate');
select throws_ok($$select public.upsert_review('a0000000-0000-4000-8000-000000000001','no')$$,'42501',null,'confirmed author cannot review');
select lives_ok($$select public.delete_review('a0000000-0000-4000-8000-000000000001')$$,'deleting another review is harmless');
select lives_ok($$update public.reviews set body='tampered' where work_id='a0000000-0000-4000-8000-000000000001'$$,'direct update cannot modify another review');
select lives_ok($$do $x$ begin if public.work_reviews('a0000000-0000-4000-8000-000000000001')->'reviews'->0->>'body' <> 'second' then raise exception 'review changed'; end if; end $x$ $$,'other review remains unchanged');
set local request.jwt.claims='{"sub":"10000000-0000-4000-8000-000000000004","role":"authenticated"}';
select throws_ok($$select public.set_rating('a0000000-0000-4000-8000-000000000001',3::smallint)$$,'42501',null,'publisher cannot rate');
select throws_ok($$select public.upsert_review('a0000000-0000-4000-8000-000000000001','no')$$,'42501',null,'publisher cannot review');

-- Verify the reader's saved review and the visibility boundary as a different account.
select lives_ok($$do $x$ declare j jsonb; begin j := public.work_reviews('a0000000-0000-4000-8000-000000000001'); if j->'reviews'->0->>'body' <> 'second' or (j->'reviews'->0->>'rating')::int <> 5 then raise exception 'review or rating missing'; end if; end $x$ $$,'review includes only its author rating');
select ok(public.work_reviews('a0000000-0000-4000-8000-000000000001') ? 'stats', 'statistics key exists even below threshold');
select lives_ok($$do $x$ begin if (select count(*) from public.ratings) <> 0 then raise exception 'foreign rating exposed'; end if; end $x$ $$,'other ratings unavailable through table');
select lives_ok($$do $x$ begin if (select count(*) from public.reviews where work_id='a0000000-0000-4000-8000-000000000001') <> 1 then raise exception 'review missing'; end if; end $x$ $$,'other review survived attempted deletion');
reset role;
insert into public.blocks(blocker_id,blocked_id) values ('10000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000002');
set local role authenticated;
select lives_ok($$do $x$ begin if jsonb_array_length(public.work_reviews('a0000000-0000-4000-8000-000000000001')->'reviews') <> 0 or (select count(*) from public.reviews where work_id='a0000000-0000-4000-8000-000000000001') <> 0 then raise exception 'blocked review visible'; end if; end $x$ $$,'blocker cannot see review');
set local request.jwt.claims='{"sub":"10000000-0000-4000-8000-000000000002","role":"authenticated"}';
select lives_ok($$do $x$ begin if public.is_blocked_with('10000000-0000-4000-8000-000000000004') is not true then raise exception 'reverse block missing'; end if; end $x$ $$,'block applies in reverse');
select lives_ok($$select public.delete_review('a0000000-0000-4000-8000-000000000001')$$,'reader deletes own review');
select lives_ok($$do $x$ begin if (select count(*) from public.reviews where work_id='a0000000-0000-4000-8000-000000000001') <> 0 then raise exception 'review still exists'; end if; end $x$ $$,'deleted review disappears');
set local request.jwt.claims='{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok($$do $x$ begin if jsonb_array_length(public.work_reviews('a0000000-0000-4000-8000-000000000001')->'reviews') <> 0 then raise exception 'rating-only user exposed'; end if; end $x$ $$,'rating without review remains invisible');
set local request.jwt.claims='{"sub":"10000000-0000-4000-8000-000000000002","role":"authenticated"}';
select lives_ok($$select public.set_rating('a0000000-0000-4000-8000-000000000001',null::smallint)$$,'reader clears rating');
select lives_ok($$do $x$ begin if (select count(*) from public.ratings) <> 0 then raise exception 'rating still exists'; end if; end $x$ $$,'cleared rating disappears');


set local request.jwt.claims='{"sub":"10000000-0000-4000-8000-000000000005","role":"authenticated"}';
select lives_ok($$select public.upsert_review('a0000000-0000-4000-8000-000000000001','Another review')$$,'another reader reviews');
set local request.jwt.claims='{"sub":"10000000-0000-4000-8000-000000000002","role":"authenticated"}';
select lives_ok($$select public.upsert_review('a0000000-0000-4000-8000-000000000001','Reader review')$$,'reader reviews again');
select public.set_block('10000000-0000-4000-8000-000000000005',true);
select lives_ok($$do $x$ begin if jsonb_array_length(public.work_reviews('a0000000-0000-4000-8000-000000000001')->'reviews') <> 0 then raise exception 'blocked review visible'; end if; end $x$ $$,'blocker does not see blocked reader review');
set local request.jwt.claims='{"sub":"10000000-0000-4000-8000-000000000005","role":"authenticated"}';
select lives_ok($$do $x$ begin if jsonb_array_length(public.work_reviews('a0000000-0000-4000-8000-000000000001')->'reviews') <> 0 then raise exception 'blocker review visible'; end if; end $x$ $$,'blocked reader does not see blocker review');


reset role;
insert into auth.users(id,email,raw_user_meta_data) values
 ('10000000-0000-4000-8000-000000000006','stats1@reviews.test','{"display_name":"Stats 1"}'),
 ('10000000-0000-4000-8000-000000000007','stats2@reviews.test','{"display_name":"Stats 2"}'),
 ('10000000-0000-4000-8000-000000000008','stats3@reviews.test','{"display_name":"Stats 3"}'),
 ('10000000-0000-4000-8000-000000000009','stats4@reviews.test','{"display_name":"Stats 4"}'),
 ('10000000-0000-4000-8000-000000000010','stats5@reviews.test','{"display_name":"Stats 5"}'),
 ('10000000-0000-4000-8000-000000000011','stats6@reviews.test','{"display_name":"Stats 6"}');
insert into public.ratings(user_id,work_id,value) values
 ('10000000-0000-4000-8000-000000000006','a0000000-0000-4000-8000-000000000001',5),
 ('10000000-0000-4000-8000-000000000007','a0000000-0000-4000-8000-000000000001',4),
 ('10000000-0000-4000-8000-000000000008','a0000000-0000-4000-8000-000000000001',3),
 ('10000000-0000-4000-8000-000000000009','a0000000-0000-4000-8000-000000000001',2);
set local role authenticated;
set local request.jwt.claims='{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated"}';
select is(public.work_reviews('a0000000-0000-4000-8000-000000000001')->'stats', 'null'::jsonb, 'four ratings return null stats');
reset role;
insert into public.ratings(user_id,work_id,value) values ('10000000-0000-4000-8000-000000000010','a0000000-0000-4000-8000-000000000001',1);
set local role authenticated;
select is(public.work_reviews('a0000000-0000-4000-8000-000000000001')->'stats', '{"average":3.0,"count":5,"distribution":[20,20,20,20,20]}'::jsonb, 'five ratings show correct stats');
select is(jsonb_array_length(public.work_reviews('a0000000-0000-4000-8000-000000000001')->'reviews'),2,'rating-only people remain absent from individual reviews');
reset role;
insert into public.ratings(user_id,work_id,value) values ('10000000-0000-4000-8000-000000000011','a0000000-0000-4000-8000-000000000001',5);
set local role authenticated;
select is(public.work_reviews('a0000000-0000-4000-8000-000000000001')->'stats', '{"average":3.3,"count":6,"distribution":[33,17,17,17,16]}'::jsonb, 'largest remainders total 100 with deterministic ties');

select * from finish();
rollback;
