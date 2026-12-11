begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email, raw_user_meta_data) values
  ('81000000-0000-0000-0000-000000000001', 'cover-ana@test.local', '{"display_name": "Ana"}'),
  ('81000000-0000-0000-0000-000000000002', 'cover-radu@test.local', '{"display_name": "Radu"}');
update public.profiles set author_enabled = true where id = '81000000-0000-0000-0000-000000000001';
insert into public.works (id, title, owner_id, source, visibility, is_published) values
  ('82000000-0000-0000-0000-000000000001', 'Cu titlu', '81000000-0000-0000-0000-000000000001', 'author', 'public', true);
insert into storage.objects (bucket_id, name, owner_id) values
  ('public-media', '81000000-0000-0000-0000-000000000001/covers/a.jpg', '81000000-0000-0000-0000-000000000001');

set local role authenticated;
set local request.jwt.claims to '{"sub": "81000000-0000-0000-0000-000000000001", "role": "authenticated"}';

select lives_ok($$select public.set_work_cover('82000000-0000-0000-0000-000000000001', '81000000-0000-0000-0000-000000000001/covers/a.jpg', 3::smallint)$$, 'the owner sets a cover with a title colour');
select is((select w ->> 'coverTitleColor' from jsonb_array_elements(public.profile_works('81000000-0000-0000-0000-000000000001')) w), '3', 'the profile reads the colour');
select is(public.get_work_connections('82000000-0000-0000-0000-000000000001') -> 'work' ->> 'coverTitleColor', '3', 'the book page reads the colour');

select throws_ok($$select public.set_work_cover('82000000-0000-0000-0000-000000000001', '81000000-0000-0000-0000-000000000001/covers/a.jpg', 5::smallint)$$, '22023', 'invalid title colour', 'only the five set colours are accepted');
select throws_ok($$select public.set_work_cover('82000000-0000-0000-0000-000000000001', null, 1::smallint)$$, '22023', 'invalid title colour', 'a colour needs an image');

select lives_ok($$select public.set_work_cover('82000000-0000-0000-0000-000000000001', '81000000-0000-0000-0000-000000000001/covers/a.jpg')$$, 'a cover without a colour means no title over it');
select is((select w ->> 'coverTitleColor' from jsonb_array_elements(public.profile_works('81000000-0000-0000-0000-000000000001')) w), null, 'no colour is read as null');

select public.set_work_cover('82000000-0000-0000-0000-000000000001', '81000000-0000-0000-0000-000000000001/covers/a.jpg', 2::smallint);
select public.set_work_cover('82000000-0000-0000-0000-000000000001', null);
select is((select cover_title_color from public.works where id = '82000000-0000-0000-0000-000000000001'), null, 'removing the cover clears its title colour');

set local request.jwt.claims to '{"sub": "81000000-0000-0000-0000-000000000002", "role": "authenticated"}';
select throws_ok($$select public.set_work_cover('82000000-0000-0000-0000-000000000001', null, null)$$, '42501', 'not allowed', 'only the owner changes the cover');

select * from finish();
rollback;
