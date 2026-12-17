-- 05.1 events_are_explicit: who may create, who appears, the followed filter, blocks, intents and notifications.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, raw_user_meta_data) values
 ('e1000000-0000-0000-0000-000000000001', 'w@events.test', '{"display_name":"Writer"}'),
 ('e1000000-0000-0000-0000-000000000002', 'p@events.test', '{"display_name":"Poet"}'),
 ('e1000000-0000-0000-0000-000000000003', 'r@events.test', '{"display_name":"Reader"}'),
 ('e1000000-0000-0000-0000-000000000004', 's@events.test', '{"display_name":"Blocked"}'),
 ('e1000000-0000-0000-0000-000000000005', 'b@events.test', '{"display_name":"House","account_kind":"publisher","publisher_kind":"publishing_house"}');
update public.profiles set author_enabled = true where id in ('e1000000-0000-0000-0000-000000000001', 'e1000000-0000-0000-0000-000000000002');
insert into public.works (id, title, source, owner_id, visibility, is_published) values
 ('e2000000-0000-0000-0000-000000000001', 'Public book', 'author', 'e1000000-0000-0000-0000-000000000001', 'public', true),
 ('e2000000-0000-0000-0000-000000000002', 'Private book', 'author', 'e1000000-0000-0000-0000-000000000001', 'private', false);
insert into public.follows (follower_id, followed_id) values ('e1000000-0000-0000-0000-000000000003', 'e1000000-0000-0000-0000-000000000001');
insert into public.blocks (blocker_id, blocked_id) values ('e1000000-0000-0000-0000-000000000001', 'e1000000-0000-0000-0000-000000000004');

create temporary table ids (name text primary key, id uuid);
grant all on ids to authenticated;

set local role authenticated;

-- Creating
set local request.jwt.claims = '{"sub":"e1000000-0000-0000-0000-000000000003","role":"authenticated"}';
select throws_ok($$select public.create_event('{"title":"Mine","startsAt":"2030-01-10T16:00:00Z","timezone":"Europe/Bucharest","lat":44.43,"lng":26.10}')$$,
  '42501', null, 'reader cannot create an event');

set local request.jwt.claims = '{"sub":"e1000000-0000-0000-0000-000000000001","role":"authenticated"}';
select throws_ok($$select public.create_event(jsonb_build_object('title', repeat('a', 201), 'startsAt', '2030-01-10T16:00:00Z', 'timezone', 'Europe/Bucharest', 'lat', 44.43, 'lng', 26.10))$$,
  '22023', null, 'create_event refuses a title over 200 characters');
select throws_ok($$select public.create_event('{"title":"Late","startsAt":"2030-01-10T16:00:00Z","endsAt":"2030-01-10T15:00:00Z","timezone":"Europe/Bucharest","lat":44.43,"lng":26.10}')$$,
  '22023', null, 'create_event refuses an end before the start');
select throws_ok($$select public.create_event('{"title":"Zone","startsAt":"2030-01-10T16:00:00Z","timezone":"Mars/Base","lat":44.43,"lng":26.10}')$$,
  '22023', null, 'create_event refuses an unknown time zone');

insert into ids select 'launch', public.create_event(jsonb_build_object(
  'title', 'Launch', 'startsAt', '2030-01-10T16:00:00Z', 'timezone', 'Europe/Bucharest', 'venue', 'Bookshop', 'lat', 44.43, 'lng', 26.10,
  'creatorId', 'e1000000-0000-0000-0000-000000000002',
  'participantIds', jsonb_build_array('e1000000-0000-0000-0000-000000000002'),
  'workIds', jsonb_build_array('e2000000-0000-0000-0000-000000000001', 'e2000000-0000-0000-0000-000000000002')));
select ok((select id from ids where name = 'launch') is not null, 'a writer creates an event');

set local request.jwt.claims = '{"sub":"e1000000-0000-0000-0000-000000000005","role":"authenticated"}';
insert into ids select 'fair', public.create_event('{"title":"Fair","startsAt":"2030-02-10T09:00:00Z","timezone":"Europe/Bucharest","lat":45.65,"lng":25.60}');
select ok((select id from ids where name = 'fair') is not null, 'a publication creates an event before approval');
select throws_ok($$insert into public.events (creator_id, title, starts_at, timezone, location) values (auth.uid(), 'Direct', now(), 'UTC', 'POINT(0 0)')$$,
  '42501', null, 'a client cannot insert an event directly');

reset role;
select is((select creator_id from public.events where id = (select id from ids where name = 'launch')), 'e1000000-0000-0000-0000-000000000001'::uuid,
  'a client cannot create an event for another account');
select results_eq($$select account_id::text, status::text from public.event_participants where event_id = (select id from ids where name = 'launch') order by account_id$$,
  $$values ('e1000000-0000-0000-0000-000000000001', 'confirmed'), ('e1000000-0000-0000-0000-000000000002', 'pending')$$,
  'creator is confirmed, invitee pending');
select results_eq($$select work_id from public.event_works where event_id = (select id from ids where name = 'launch')$$,
  $$values ('e2000000-0000-0000-0000-000000000001'::uuid)$$, 'only public books are linked');
select results_eq($$select kind, recipient_ids from public.domain_events where subject_id = (select id from ids where name = 'launch')$$,
  $$values ('event_invited', array['e1000000-0000-0000-0000-000000000002'::uuid])$$, 'inviting enqueues one event_invited');
set local role authenticated;

-- Who appears
set local request.jwt.claims = '{"sub":"e1000000-0000-0000-0000-000000000003","role":"authenticated"}';
select is(jsonb_array_length(public.event_detail((select id from ids where name = 'launch'))->'participants'), 1, 'an unconfirmed participant is hidden');
select is((select followed from public.map_items() where id = (select id from ids where name = 'launch')), true, 'the followed filter uses only real follows: followed creator');
select is((select followed from public.map_items() where id = (select id from ids where name = 'fair')), false, 'the followed filter uses only real follows: unfollowed publication');

set local request.jwt.claims = '{"sub":"e1000000-0000-0000-0000-000000000002","role":"authenticated"}';
select is(public.event_detail((select id from ids where name = 'launch'))->>'myInvitation', 'pending', 'the invitee sees their own pending invitation');
select is((select count(*)::int from public.my_event_invitations()), 1, 'my_event_invitations lists it');
select lives_ok($$select public.confirm_event_participant((select id from ids where name = 'launch'), true)$$, 'the invitee confirms');

set local request.jwt.claims = '{"sub":"e1000000-0000-0000-0000-000000000003","role":"authenticated"}';
select is(jsonb_array_length(public.event_detail((select id from ids where name = 'launch'))->'participants'), 2, 'after confirming the participant is public');

-- A followed participant highlights someone else's event
set local request.jwt.claims = '{"sub":"e1000000-0000-0000-0000-000000000005","role":"authenticated"}';
select lives_ok($$select public.update_event((select id from ids where name = 'fair'), '{"title":"Fair","startsAt":"2030-02-10T09:00:00Z","timezone":"Europe/Bucharest","lat":45.65,"lng":25.60,"participantIds":["e1000000-0000-0000-0000-000000000001"]}')$$,
  'the publication invites the writer');
set local request.jwt.claims = '{"sub":"e1000000-0000-0000-0000-000000000003","role":"authenticated"}';
select is((select followed from public.map_items() where id = (select id from ids where name = 'fair')), false, 'a pending participant does not count as followed');
set local request.jwt.claims = '{"sub":"e1000000-0000-0000-0000-000000000001","role":"authenticated"}';
select lives_ok($$select public.confirm_event_participant((select id from ids where name = 'fair'), true)$$, 'the writer confirms');
set local request.jwt.claims = '{"sub":"e1000000-0000-0000-0000-000000000003","role":"authenticated"}';
select is((select followed from public.map_items() where id = (select id from ids where name = 'fair')), true, 'a confirmed followed participant counts as followed');

-- Blocks
set local request.jwt.claims = '{"sub":"e1000000-0000-0000-0000-000000000004","role":"authenticated"}';
select is((select count(*)::int from public.map_items() where id = (select id from ids where name = 'launch')), 0, 'a blocked account never sees the event on the map');
select is(public.event_detail((select id from ids where name = 'launch')), null, 'a blocked account never opens the event');

-- Intents
set local request.jwt.claims = '{"sub":"e1000000-0000-0000-0000-000000000003","role":"authenticated"}';
select lives_ok($$select public.set_event_intent((select id from ids where name = 'launch'), 'going')$$, 'a reader marks Going');
select lives_ok($$select public.set_event_intent((select id from ids where name = 'launch'), 'interested')$$, 'and changes to Interested');
select is(public.event_detail((select id from ids where name = 'launch'))->>'myIntent', 'interested', 'the page shows the reader''s intent');
select lives_ok($$select public.set_event_intent((select id from ids where name = 'launch'), 'not_going')$$, 'and says No');
select is(public.event_detail((select id from ids where name = 'launch'))->>'myIntent', 'not_going', 'the page shows the No');
select lives_ok($$select public.set_event_intent((select id from ids where name = 'launch'), null)$$, 'and clears it');
select is((select count(*)::int from public.event_intents), 0, 'intent is not a ticket: clearing leaves nothing');
set local request.jwt.claims = '{"sub":"e1000000-0000-0000-0000-000000000005","role":"authenticated"}';
select throws_ok($$select public.set_event_intent((select id from ids where name = 'launch'), 'going')$$, '42501', null, 'a publication cannot mark intent');
set local request.jwt.claims = '{"sub":"e1000000-0000-0000-0000-000000000001","role":"authenticated"}';
select throws_ok($$select public.set_event_intent((select id from ids where name = 'launch'), 'going')$$, '42501', null, 'the creator cannot mark intent');

-- Edits notify once
set local request.jwt.claims = '{"sub":"e1000000-0000-0000-0000-000000000003","role":"authenticated"}';
select lives_ok($$select public.set_event_intent((select id from ids where name = 'launch'), 'going')$$, 'the reader is going');
set local request.jwt.claims = '{"sub":"e1000000-0000-0000-0000-000000000002","role":"authenticated"}';
select throws_ok($$select public.update_event((select id from ids where name = 'launch'), '{"title":"Hijack","startsAt":"2030-01-10T16:00:00Z","timezone":"Europe/Bucharest","lat":44.43,"lng":26.10}')$$,
  '42501', null, 'only the creator edits');
set local request.jwt.claims = '{"sub":"e1000000-0000-0000-0000-000000000001","role":"authenticated"}';
select lives_ok($$select public.update_event((select id from ids where name = 'launch'), '{"title":"Launch, new hour","startsAt":"2030-01-10T17:00:00Z","timezone":"Europe/Bucharest","venue":"Bookshop","lat":44.43,"lng":26.10,"participantIds":["e1000000-0000-0000-0000-000000000002"],"workIds":["e2000000-0000-0000-0000-000000000001"]}')$$, 'the creator edits');
select lives_ok($$select public.update_event((select id from ids where name = 'launch'), '{"title":"Launch, new hour","startsAt":"2030-01-10T17:00:00Z","timezone":"Europe/Bucharest","venue":"Bookshop","lat":44.43,"lng":26.10,"participantIds":["e1000000-0000-0000-0000-000000000002"],"workIds":["e2000000-0000-0000-0000-000000000001"]}')$$, 'and repeats the same edit');
reset role;
select results_eq($$select recipient_ids from public.domain_events where kind = 'event_changed' and subject_id = (select id from ids where name = 'launch')$$,
  $$values (array['e1000000-0000-0000-0000-000000000003'::uuid])$$, 'an edit notifies Interested and Going people once');
select is((select status::text from public.event_participants where event_id = (select id from ids where name = 'launch') and account_id = 'e1000000-0000-0000-0000-000000000002'), 'confirmed',
  'an edit keeps a confirmed participant confirmed');
set local role authenticated;

-- Cancellation
set local request.jwt.claims = '{"sub":"e1000000-0000-0000-0000-000000000001","role":"authenticated"}';
select lives_ok($$select public.cancel_event((select id from ids where name = 'launch'))$$, 'the creator cancels');
select lives_ok($$select public.cancel_event((select id from ids where name = 'launch'))$$, 'cancelling again changes nothing');
select throws_ok($$select public.update_event((select id from ids where name = 'launch'), '{"title":"Back","startsAt":"2030-01-10T17:00:00Z","timezone":"Europe/Bucharest","lat":44.43,"lng":26.10}')$$,
  '22023', null, 'a cancelled event cannot be edited');
set local request.jwt.claims = '{"sub":"e1000000-0000-0000-0000-000000000003","role":"authenticated"}';
select is(public.event_detail((select id from ids where name = 'launch'))->>'cancelled', 'true', 'cancellation keeps the page');
select is((select cancelled from public.map_items() where id = (select id from ids where name = 'launch')), true, 'the map still lists it, marked');
select throws_ok($$select public.set_event_intent((select id from ids where name = 'launch'), 'interested')$$, '22023', null, 'no intent on a cancelled event');
reset role;
select is((select count(*)::int from public.domain_events where kind = 'event_cancelled' and subject_id = (select id from ids where name = 'launch')), 1,
  'cancellation notifies once');

select * from finish();
rollback;
