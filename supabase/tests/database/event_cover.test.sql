-- An event's cover photo stays in its creator's folder and comes back with the event.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, raw_user_meta_data) values
 ('c1000000-0000-0000-0000-000000000001', 'w@cover.test', '{"display_name":"Writer"}');
update public.profiles set author_enabled = true where id = 'c1000000-0000-0000-0000-000000000001';
create temporary table ids (name text primary key, id uuid);
grant all on ids to authenticated;
set local role authenticated;
set local request.jwt.claims = '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated"}';

select throws_ok($$select public.create_event('{"title":"E","startsAt":"2030-01-10T16:00:00Z","timezone":"Europe/Bucharest","lat":44.43,"lng":26.10,"coverPath":"someone-else/events/a.jpg"}')$$,
  '22023', null, 'a cover outside the creator folder is refused');
insert into ids select 'e', public.create_event('{"title":"E","startsAt":"2030-01-10T16:00:00Z","timezone":"Europe/Bucharest","lat":44.43,"lng":26.10,"coverPath":"c1000000-0000-0000-0000-000000000001/events/a.jpg"}');
select is(public.event_detail((select id from ids where name = 'e'))->>'coverPath', 'c1000000-0000-0000-0000-000000000001/events/a.jpg', 'the cover comes back with the event');
select public.update_event((select id from ids where name = 'e'), '{"title":"E","startsAt":"2030-01-10T16:00:00Z","timezone":"Europe/Bucharest","lat":44.43,"lng":26.10}');
select is(public.event_detail((select id from ids where name = 'e'))->>'coverPath', null, 'leaving it out removes the cover');

select * from finish();
rollback;
