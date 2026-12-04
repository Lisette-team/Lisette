-- Front camera gaze: the camera consent is separate, needs a consent row and a level other than off,
-- and a session is marked as using the camera only when the reader allowed it.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id,email,raw_user_meta_data) values
 ('a0000000-0000-0000-0000-000000000001','camera-author@test.local','{"display_name":"Author"}'),
 ('b0000000-0000-0000-0000-000000000001','camera-reader1@test.local','{"display_name":"Reader"}'),
 ('b0000000-0000-0000-0000-000000000002','camera-reader2@test.local','{"display_name":"Reader"}');
update public.profiles set author_enabled=true where id='a0000000-0000-0000-0000-000000000001';
insert into public.works (id,title,owner_id,source,visibility) values ('c0000000-0000-0000-0000-000000000001','Work','a0000000-0000-0000-0000-000000000001','author','public');
insert into public.contents (id,kind,account_id,work_id) values ('d0000000-0000-0000-0000-000000000001','excerpt','a0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001');
insert into public.excerpts (content_id,share_kind,source,audience) values ('d0000000-0000-0000-0000-000000000001','excerpt','own_work','public');
insert into public.text_versions (id,excerpt_id,body,sha256) values ('e0000000-0000-0000-0000-000000000001','d0000000-0000-0000-0000-000000000001','<p>Alpha beta</p>',repeat('c',64));
update public.excerpts set published_version_id='e0000000-0000-0000-0000-000000000001' where content_id='d0000000-0000-0000-0000-000000000001';

create temporary table payload(pages jsonb);
grant select on payload to authenticated;
insert into payload select jsonb_build_array(jsonb_build_object('page',0,'noise',null,'motion',null,'segments',jsonb_build_array(
 jsonb_build_object('segment',0,'ms',6000,'words',2,'revisits',0,'hash',(select hash from public.text_paragraphs('<p>Alpha beta</p>') where segment=0)))));

set local role authenticated;

-- Reader 1: never asked, then standard consent.
set local request.jwt.claims to '{"sub":"b0000000-0000-0000-0000-000000000001","role":"authenticated"}';
select is(public.reading_patterns_context('d0000000-0000-0000-0000-000000000001')->'cameraAllowed','null'::jsonb,'cameraAllowed is null before any consent');
select throws_ok($$select public.set_reading_camera_consent(true)$$,'42501',null,'the camera cannot be allowed without a consent row');
select throws_ok($$select public.set_reading_camera_consent(false)$$,'42501',null,'declining also needs a consent row');
select public.set_reading_pattern_consent('standard',false);
select lives_ok($$select public.set_reading_camera_consent(true)$$,'the camera can be allowed with standard consent');
select is(public.reading_patterns_context('d0000000-0000-0000-0000-000000000001')->'cameraAllowed','true'::jsonb,'the context gives true');
select is(public.record_reading_session('d0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000001',(select pages from payload),null,used_camera => true),true,'a session with the camera is recorded');
select is(public.record_reading_session('d0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000001',(select pages from payload),null),true,'a session without the argument is recorded');
select lives_ok($$select public.set_reading_camera_consent(false)$$,'the camera can be declined again');
select is((select level::text from public.reading_consents where user_id='b0000000-0000-0000-0000-000000000001'),'standard','declining the camera does not change the level');
select is(public.reading_patterns_context('d0000000-0000-0000-0000-000000000001')->'cameraAllowed','false'::jsonb,'the context gives false');
select public.record_reading_session('d0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000001',(select pages from payload),null,used_camera => true);
select public.set_reading_camera_consent(true);
select public.set_reading_pattern_consent('off',false);
select is((select camera_allowed from public.reading_consents where user_id='b0000000-0000-0000-0000-000000000001'),false,'turning consent off also turns the camera off');
select throws_ok($$select public.set_reading_camera_consent(true)$$,'42501',null,'the camera cannot be allowed while consent is off');

-- Reader 2: asked about consent, never about the camera: stays null after a level change.
set local request.jwt.claims to '{"sub":"b0000000-0000-0000-0000-000000000002","role":"authenticated"}';
select public.set_reading_pattern_consent('standard',false);
select public.set_reading_pattern_consent('off',false);
select is((select camera_allowed from public.reading_consents where user_id='b0000000-0000-0000-0000-000000000002'),null,'turning consent off keeps a never-asked camera null');

reset role;
select is((select array_agg(used_camera order by used_camera desc) from public.reading_sessions where reader_id='b0000000-0000-0000-0000-000000000001'),array[true,false,false],'used_camera is stored only when the camera was allowed');
select throws_ok($$update public.reading_consents set level='off', camera_allowed=true where user_id='b0000000-0000-0000-0000-000000000002'$$,'23514',null,'the camera cannot be allowed with consent off');

select * from finish();
rollback;
