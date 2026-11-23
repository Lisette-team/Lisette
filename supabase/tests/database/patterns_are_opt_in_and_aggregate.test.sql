-- Task 03.5: reading patterns are opt-in, recorded only on public excerpts and read only as an aggregate.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Author, two publications, a follower and twelve readers.
insert into auth.users (id,email,raw_user_meta_data) values
 ('a0000000-0000-0000-0000-000000000001','patterns-author@test.local','{"display_name":"Author"}'),
 ('a0000000-0000-0000-0000-000000000002','patterns-pub1@test.local','{"display_name":"P1","account_kind":"publisher","publisher_kind":"publishing_house"}'),
 ('a0000000-0000-0000-0000-000000000003','patterns-pub2@test.local','{"display_name":"P2","account_kind":"publisher","publisher_kind":"literary_magazine"}');
insert into auth.users (id,email,raw_user_meta_data)
 select ('b0000000-0000-0000-0000-0000000000' || lpad(n::text,2,'0'))::uuid, 'patterns-reader' || n || '@test.local', '{"display_name":"Reader"}'::jsonb
 from generate_series(1,12) n;
update public.profiles set author_enabled=true where id='a0000000-0000-0000-0000-000000000001';
update public.publishers set approval_status='approved' where id in ('a0000000-0000-0000-0000-000000000002','a0000000-0000-0000-0000-000000000003');
insert into public.works (id,title,owner_id,source,visibility) values ('c0000000-0000-0000-0000-000000000001','Work','a0000000-0000-0000-0000-000000000001','author','public');
insert into public.manuscript_versions (id,work_id,storage_path,sha256,byte_size,page_count) values ('c1000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001','test/patterns.pdf',repeat('b',64),100,3);

-- Public excerpt (3 paragraphs), a followers-only excerpt, a page share and an unpublished revision.
insert into public.contents (id,kind,account_id,work_id) values
 ('d0000000-0000-0000-0000-000000000001','excerpt','a0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001'),
 ('d0000000-0000-0000-0000-000000000002','excerpt','a0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001'),
 ('d0000000-0000-0000-0000-000000000003','excerpt','a0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001');
insert into public.excerpts (content_id,share_kind,source,audience) values
 ('d0000000-0000-0000-0000-000000000001','excerpt','own_work','public'),
 ('d0000000-0000-0000-0000-000000000002','excerpt','own_work','followers'),
 ('d0000000-0000-0000-0000-000000000003','beta_pages','own_work','public');
insert into public.text_versions (id,excerpt_id,body,sha256) values
 ('e0000000-0000-0000-0000-000000000001','d0000000-0000-0000-0000-000000000001','<p>Note</p><blockquote><p>One</p><p>Two</p></blockquote>',repeat('c',64)),
 ('e0000000-0000-0000-0000-000000000002','d0000000-0000-0000-0000-000000000002','<p>Followers</p>',repeat('d',64)),
 ('e0000000-0000-0000-0000-000000000003','d0000000-0000-0000-0000-000000000003','p. 1–2',repeat('e',64)),
 ('e0000000-0000-0000-0000-000000000004','d0000000-0000-0000-0000-000000000001','<p>Revised, not approved</p>',repeat('f',64));
update public.excerpts set published_version_id='e0000000-0000-0000-0000-000000000001' where content_id='d0000000-0000-0000-0000-000000000001';
update public.excerpts set published_version_id='e0000000-0000-0000-0000-000000000002' where content_id='d0000000-0000-0000-0000-000000000002';
update public.excerpts set published_version_id='e0000000-0000-0000-0000-000000000003' where content_id='d0000000-0000-0000-0000-000000000003';
insert into public.follows (follower_id,followed_id) values ('b0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000001');

select is(public.text_segment_count('<p>Note</p><blockquote><p>One</p><p>Two</p></blockquote>'),3,'segments are the paragraphs of the HTML text');
select is(public.text_segment_count(E'First\n\nSecond\n\n\nThird'),3,'plain text splits on blank lines');

set local role authenticated;

-- Without consent nothing is stored.
set local request.jwt.claims to '{"sub":"b0000000-0000-0000-0000-000000000001","role":"authenticated"}';
select is(public.record_reading_session('d0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000001','[{"segment":0,"ms":4000,"revisits":0}]'::jsonb,null,'{}'::jsonb),false,'a reader without consent is not recorded');
select throws_ok($$select count(*) from public.reading_sessions$$,'42501',null,'sessions cannot be read directly');
reset role;
select is((select count(*) from public.reading_sessions),0::bigint,'nothing is stored without consent');
set local role authenticated;

select is(public.reading_patterns_context('d0000000-0000-0000-0000-000000000001')->>'consent',null,'a reader who was never asked has no consent row');
select is((public.reading_patterns_context('d0000000-0000-0000-0000-000000000001')->>'recordable')::boolean,true,'a public excerpt can be recorded');
select is((public.reading_patterns_context('d0000000-0000-0000-0000-000000000002')->>'recordable')::boolean,false,'a followers-only excerpt is not recordable');
select is((public.reading_patterns_context('d0000000-0000-0000-0000-000000000001')->>'canSeePatterns')::boolean,false,'a reader cannot open the patterns');

-- Standard consent without the microphone: position is kept, noise stays empty.
select lives_ok($$select public.set_reading_pattern_consent('standard',false)$$,'reader chooses standard consent');
select is((select level::text from public.reading_consents where user_id='b0000000-0000-0000-0000-000000000001'),'standard','reader sees their own consent');
select is(public.record_reading_session('d0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000001','[{"segment":0,"ms":3000,"revisits":0},{"segment":1,"ms":9000,"revisits":2}]'::jsonb,1,'{"motion":"still","noise":"loud"}'::jsonb),true,'a consenting reader is recorded');

-- What cannot be recorded.
select throws_ok($$select public.record_reading_session('d0000000-0000-0000-0000-000000000002','e0000000-0000-0000-0000-000000000002','[{"segment":0,"ms":1000,"revisits":0}]'::jsonb,null,'{}'::jsonb)$$,'42501',null,'a followers-only excerpt cannot be recorded, even for a follower');
select throws_ok($$select public.record_reading_session('d0000000-0000-0000-0000-000000000003','e0000000-0000-0000-0000-000000000003','[{"segment":0,"ms":1000,"revisits":0}]'::jsonb,null,'{}'::jsonb)$$,'42501',null,'a page share cannot be recorded');
select throws_ok($$select public.record_reading_session('c1000000-0000-0000-0000-000000000001','c1000000-0000-0000-0000-000000000001','[{"segment":0,"ms":1000,"revisits":0}]'::jsonb,null,'{}'::jsonb)$$,'42501',null,'a manuscript cannot be recorded');
select throws_ok($$select public.record_reading_session('d0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000004','[{"segment":0,"ms":1000,"revisits":0}]'::jsonb,null,'{}'::jsonb)$$,'42501',null,'an unpublished text version cannot be recorded');
select throws_ok($$select public.record_reading_session('d0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000001','[{"segment":3,"ms":1000,"revisits":0}]'::jsonb,null,'{}'::jsonb)$$,'22023',null,'a segment outside the text is refused');
select throws_ok($$select public.record_reading_session('d0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000001','[{"segment":0,"ms":-5,"revisits":0}]'::jsonb,null,'{}'::jsonb)$$,'22023',null,'negative time is refused');

reset role;
select is((select noise::text from public.reading_sessions where reader_id='b0000000-0000-0000-0000-000000000001'),null,'noise stays empty when the microphone was not allowed');
select is((select motion::text from public.reading_sessions where reader_id='b0000000-0000-0000-0000-000000000001'),'still','motion is kept as still/moving');
select is((select count(*) from public.reading_sessions),1::bigint,'only the allowed session is stored');
set local role authenticated;

-- The author: below 10 readers and no no-threshold reader, nothing is shown.
set local request.jwt.claims to '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated"}';
select is((public.get_excerpt_patterns('d0000000-0000-0000-0000-000000000001')->>'belowThreshold')::boolean,true,'below 10 readers the author gets belowThreshold');
select is((public.get_excerpt_patterns('d0000000-0000-0000-0000-000000000001')->>'readers')::int,0,'a standard reader alone is not counted');
select is(jsonb_array_length(public.get_excerpt_patterns('d0000000-0000-0000-0000-000000000001')->'segments'),0,'no shading below the threshold');
select is((public.reading_patterns_context('d0000000-0000-0000-0000-000000000001')->>'canSeePatterns')::boolean,true,'the author can open the patterns');
select is((public.reading_patterns_context('d0000000-0000-0000-0000-000000000001')->>'recordable')::boolean,false,'the author reading is not recordable');
select is(public.record_reading_session('d0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000001','[{"segment":0,"ms":1000,"revisits":0}]'::jsonb,null,'{}'::jsonb),false,'the author reading their own excerpt is not recorded');

-- A no-threshold reader with the microphone allowed.
set local request.jwt.claims to '{"sub":"b0000000-0000-0000-0000-000000000002","role":"authenticated"}';
select public.set_reading_pattern_consent('no_threshold',true);
select is(public.record_reading_session('d0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000001','[{"segment":0,"ms":2000,"revisits":0},{"segment":2,"ms":8000,"revisits":1}]'::jsonb,null,'{"motion":"moving","noise":"quiet"}'::jsonb),true,'a no-threshold reader is recorded');
select throws_ok($$select public.get_excerpt_patterns('d0000000-0000-0000-0000-000000000001')$$,'42501',null,'another reader cannot see the patterns');

set local request.jwt.claims to '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated"}';
select set_config('test.patterns',public.get_excerpt_patterns('d0000000-0000-0000-0000-000000000001')::text,true);
select is((current_setting('test.patterns')::jsonb->>'belowThreshold')::boolean,true,'still below the threshold');
select is((current_setting('test.patterns')::jsonb->>'readers')::int,1,'below 10, only no-threshold readers are included');
select is((current_setting('test.patterns')::jsonb->'context'->'noise'->>'quiet')::numeric,1::numeric,'noise context comes from the included reader only');
select is((current_setting('test.patterns')::jsonb->'context'->'motion'->>'moving')::numeric,1::numeric,'motion context comes from the included reader only');
select ok(current_setting('test.patterns') !~ 'b0000000-','results carry no reader IDs');
select is(current_setting('test.patterns')::jsonb->>'body','<p>Note</p><blockquote><p>One</p><p>Two</p></blockquote>','patterns describe the exact published text');

-- Sharing with a publication.
set local request.jwt.claims to '{"sub":"a0000000-0000-0000-0000-000000000002","role":"authenticated"}';
select throws_ok($$select public.get_excerpt_patterns('d0000000-0000-0000-0000-000000000001')$$,'42501',null,'a publication sees nothing before a share');
select ok(not public.can_see_excerpt_patterns('d0000000-0000-0000-0000-000000000001'),'the publication is told it has no access');
select throws_ok($$select public.share_excerpt_patterns('d0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000002',true)$$,'42501',null,'only the author can share');
select throws_ok($$select public.set_reading_pattern_consent('standard',false)$$,'42501',null,'a publication cannot consent to reading patterns');
set local request.jwt.claims to '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated"}';
select lives_ok($$select public.share_excerpt_patterns('d0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000002',true)$$,'author shares with a publication');
select lives_ok($$select public.share_excerpt_patterns('d0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000002',true)$$,'sharing twice is idempotent');
select throws_ok($$select public.share_excerpt_patterns('d0000000-0000-0000-0000-000000000001','b0000000-0000-0000-0000-000000000003',true)$$,'42501',null,'patterns are shared only with a publication');
select throws_ok($$select public.share_excerpt_patterns('d0000000-0000-0000-0000-000000000002','a0000000-0000-0000-0000-000000000002',true)$$,'42501',null,'a followers-only excerpt has no patterns to share');
select is(jsonb_array_length(public.get_excerpt_patterns('d0000000-0000-0000-0000-000000000001')->'shares'),1,'the author sees the current shares');
set local request.jwt.claims to '{"sub":"a0000000-0000-0000-0000-000000000002","role":"authenticated"}';
select is((public.get_excerpt_patterns('d0000000-0000-0000-0000-000000000001')->>'readers')::int,1,'a shared publication sees the same aggregate');
select is(public.get_excerpt_patterns('d0000000-0000-0000-0000-000000000001')->'shares','null'::jsonb,'a publication does not see the list of shares');
select is((select count(*) from public.pattern_shares),1::bigint,'the publication sees its own share');
set local request.jwt.claims to '{"sub":"a0000000-0000-0000-0000-000000000003","role":"authenticated"}';
select throws_ok($$select public.get_excerpt_patterns('d0000000-0000-0000-0000-000000000001')$$,'42501',null,'another publication sees nothing');
select is((select count(*) from public.pattern_shares),0::bigint,'another publication cannot list shares');
set local request.jwt.claims to '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated"}';
select lives_ok($$select public.share_excerpt_patterns('d0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000002',false)$$,'author stops sharing');
set local request.jwt.claims to '{"sub":"a0000000-0000-0000-0000-000000000002","role":"authenticated"}';
select throws_ok($$select public.get_excerpt_patterns('d0000000-0000-0000-0000-000000000001')$$,'42501',null,'after unsharing the publication sees nothing');

-- From 10 consenting readers, standard sessions count too.
reset role;
do $$
declare n int;
begin
 for n in 3..12 loop
  perform set_config('request.jwt.claims', json_build_object('sub','b0000000-0000-0000-0000-0000000000'||lpad(n::text,2,'0'),'role','authenticated')::text, true);
  set local role authenticated;
  perform public.set_reading_pattern_consent('standard',false);
  perform public.record_reading_session('d0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000001','[{"segment":0,"ms":1000,"revisits":0},{"segment":1,"ms":5000,"revisits":0}]'::jsonb,1,'{"motion":"still"}'::jsonb);
  reset role;
 end loop;
end $$;
set local role authenticated;
set local request.jwt.claims to '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated"}';
select set_config('test.patterns',public.get_excerpt_patterns('d0000000-0000-0000-0000-000000000001')::text,true);
select is((current_setting('test.patterns')::jsonb->>'belowThreshold')::boolean,false,'12 consenting readers meet the threshold');
select is((current_setting('test.patterns')::jsonb->>'readers')::int,12,'standard and no-threshold readers count together');
select is(jsonb_array_length(current_setting('test.patterns')::jsonb->'segments'),3,'every paragraph has a pattern');
select is((select (x->>'shade')::int from jsonb_array_elements(current_setting('test.patterns')::jsonb->'segments') x where (x->>'segment')::int=1),3,'the paragraph where readers spent most time is the darkest');
select ok((select (x->>'stopped')::numeric from jsonb_array_elements(current_setting('test.patterns')::jsonb->'segments') x where (x->>'segment')::int=1) > 0.9,'stopping points are a share of readers');
select ok(current_setting('test.patterns') !~ 'b0000000-','results above the threshold carry no reader IDs');
select ok(current_setting('test.patterns') !~ '"ms"','results carry no per-reader timings');

-- Opting out stops new sessions.
set local request.jwt.claims to '{"sub":"b0000000-0000-0000-0000-000000000001","role":"authenticated"}';
select public.set_reading_pattern_consent('off',true);
select is((select noise_allowed from public.reading_consents where user_id='b0000000-0000-0000-0000-000000000001'),false,'turning consent off also turns the microphone off');
select is(public.record_reading_session('d0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000001','[{"segment":0,"ms":1000,"revisits":0}]'::jsonb,null,'{}'::jsonb),false,'after opting out nothing new is recorded');
select is((select count(*) from public.reading_consents),1::bigint,'a reader sees only their own consent');
reset role;
select is((select count(*) from public.reading_sessions where reader_id='b0000000-0000-0000-0000-000000000001'),1::bigint,'opting out added no session');

-- No direct writes from the app.
set local role authenticated;
select throws_ok($$insert into public.reading_consents(user_id,level) values ('b0000000-0000-0000-0000-000000000001','no_threshold')$$,'42501',null,'consent is written only through the function');
select throws_ok($$insert into public.pattern_shares(excerpt_id,publisher_id) values ('d0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000003')$$,'42501',null,'shares are written only through the function');
reset role;

select * from finish();
rollback;
