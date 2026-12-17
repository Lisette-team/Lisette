-- Task 03.5: reading patterns are opt-in, recorded only on pages shared with beta readers (moved from
-- public excerpts on 2026-12-17) and read only as an aggregate (requirements "Confirmed Reading Patterns
-- for Authors (heatmap)"; docs/superpowers/specs/2026-12-17-beta-reading-patterns-design.md).
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Author, two publications and fourteen readers.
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

-- Beta share f..1 of pages 1-3, activated, with its extracted text: three paragraphs of 2, 4 and 1 words.
-- Readers 1-12 accepted it. Share f..2 is not activated yet; share f..3 has no text (a scanned PDF).
-- Reader 13 is only invited; reader 14 was revoked.
insert into auth.users (id,email,raw_user_meta_data) values
 ('b0000000-0000-0000-0000-000000000013','patterns-reader13@test.local','{"display_name":"Reader"}'),
 ('b0000000-0000-0000-0000-000000000014','patterns-reader14@test.local','{"display_name":"Reader"}');
insert into public.beta_shares (id,work_id,version_id,page_ranges,derived_path,activated_at) values
 ('f0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001','c1000000-0000-0000-0000-000000000001','{[1,4)}','test/beta1.pdf',now()),
 ('f0000000-0000-0000-0000-000000000002','c0000000-0000-0000-0000-000000000001','c1000000-0000-0000-0000-000000000001','{[1,2)}','test/beta2.pdf',null),
 ('f0000000-0000-0000-0000-000000000003','c0000000-0000-0000-0000-000000000001','c1000000-0000-0000-0000-000000000001','{[2,3)}','test/beta3.pdf',now());
insert into public.beta_share_readers (share_id,reader_id,status)
 select 'f0000000-0000-0000-0000-000000000001', ('b0000000-0000-0000-0000-0000000000' || lpad(n::text,2,'0'))::uuid, 'accepted' from generate_series(1,12) n;
insert into public.beta_share_readers (share_id,reader_id,status,revoked_at) values
 ('f0000000-0000-0000-0000-000000000001','b0000000-0000-0000-0000-000000000013','invited',null),
 ('f0000000-0000-0000-0000-000000000001','b0000000-0000-0000-0000-000000000014','revoked',now()),
 ('f0000000-0000-0000-0000-000000000002','b0000000-0000-0000-0000-000000000001','accepted',null),
 ('f0000000-0000-0000-0000-000000000003','b0000000-0000-0000-0000-000000000001','accepted',null);
select lives_ok($$select public.save_beta_text('f0000000-0000-0000-0000-000000000001','<p>Alpha beta</p><blockquote><p>Gamma <em>delta</em> epsilon zeta</p><p>Eta</p></blockquote>')$$,'the gateway saves a share''s extracted text');
select lives_ok($$select public.save_beta_text('f0000000-0000-0000-0000-000000000001','<p>Something else</p>')$$,'saving again keeps the first text');
select is((select body from public.beta_share_texts where share_id='f0000000-0000-0000-0000-000000000001'),'<p>Alpha beta</p><blockquote><p>Gamma <em>delta</em> epsilon zeta</p><p>Eta</p></blockquote>','a share''s text never changes');
select public.save_beta_text('f0000000-0000-0000-0000-000000000002','<p>Not active</p>');
select public.save_beta_text('f0000000-0000-0000-0000-000000000003','');

-- Paragraphs: same split as the app, words and a hash of the normalised text.
select is((select count(*)::int from public.text_paragraphs('<p>Alpha beta</p><blockquote><p>Gamma <em>delta</em> epsilon zeta</p><p>Eta</p></blockquote>')),3,'paragraphs are the <p> and <h3> blocks');
select is((select array_agg(words order by segment) from public.text_paragraphs('<p>Alpha beta</p><blockquote><p>Gamma <em>delta</em> epsilon zeta</p><p>Eta</p></blockquote>')),array[2,4,1],'words are counted per paragraph');
select is((select hash from public.text_paragraphs('<p class="x">Alpha&nbsp; <strong>beta</strong></p>')),(select hash from public.text_paragraphs('<p>Alpha beta</p>')),'the hash ignores markup and spacing');
select is((select hash from public.text_paragraphs('<p>Ana are mere.</p>')),'481656b0fa73b82651a113ec41089519b832cbdd73e1af591178610f2df58e2f','the hash is the SHA-256 of the normalised text, as on the phone');
select is((select hash from public.text_paragraphs('<p>Zăbovim <b>î</b>n   pădure</p>')),'05ab04b419a094e0008d7ffcbcdf829e366c2ab1972430d19a3d4b620195823b','accents and inline styling hash like the phone');
select is((select count(*)::int from public.text_paragraphs(E'First\n\nSecond\n\n\nThird')),3,'plain text splits on blank lines');
select is((select count(*)::int from public.text_paragraphs('<p>a</p><pre>b</pre><h3>c</h3>')),2,'a lookalike tag is not a paragraph');

-- Hash of paragraph n of the first text version, as the server computes it (the app computes the same).
create function pg_temp.h(n int) returns text language sql as
 $f$ select hash from public.text_paragraphs('<p>Alpha beta</p><blockquote><p>Gamma <em>delta</em> epsilon zeta</p><p>Eta</p></blockquote>') where segment = n $f$;
create function pg_temp.part(seg int, ms int, words int, revisits int default 0) returns jsonb language sql as
 $f$ select jsonb_build_object('segment', seg, 'ms', ms, 'words', words, 'revisits', revisits, 'hash', pg_temp.h(seg)) $f$;
create temporary table payload(name text primary key, pages jsonb);
grant select on payload to authenticated;
insert into payload values
 -- A typical reader: paragraph 1 is split over two pages; it takes 8 s of 11 s.
 ('fast', jsonb_build_array(
   jsonb_build_object('page',0,'noise','quiet','motion','still','segments',jsonb_build_array(pg_temp.part(0,2000,2),pg_temp.part(1,4000,2))),
   jsonb_build_object('page',1,'noise','quiet','motion','still','segments',jsonb_build_array(pg_temp.part(1,4000,2),pg_temp.part(2,1000,1))))),
 -- The same pattern read twice as slowly, coming back to the last paragraph.
 ('slow', jsonb_build_array(
   jsonb_build_object('page',0,'noise','loud','motion','moving','segments',jsonb_build_array(pg_temp.part(0,4000,2),pg_temp.part(1,8000,2))),
   jsonb_build_object('page',1,'noise','loud','motion','moving','segments',jsonb_build_array(pg_temp.part(1,8000,2),pg_temp.part(2,2000,1,1))))),
 ('short', jsonb_build_array(jsonb_build_object('page',0,'noise',null,'motion',null,'segments',jsonb_build_array(pg_temp.part(0,3000,2))))),
 ('ok6s', jsonb_build_array(jsonb_build_object('page',0,'noise',null,'motion',null,'segments',jsonb_build_array(pg_temp.part(0,6000,2))))),
 ('bad_segment', jsonb_build_array(jsonb_build_object('page',0,'noise',null,'motion',null,'segments',jsonb_build_array(jsonb_set(pg_temp.part(0,6000,2),'{segment}','3'))))),
 ('bad_hash', jsonb_build_array(jsonb_build_object('page',0,'noise',null,'motion',null,'segments',jsonb_build_array(jsonb_set(pg_temp.part(0,6000,2),'{hash}',to_jsonb(repeat('0',64))))))),
 ('bad_noise', jsonb_build_array(jsonb_build_object('page',0,'noise','deafening','motion',null,'segments',jsonb_build_array(pg_temp.part(0,6000,2))))),
 ('negative', jsonb_build_array(jsonb_build_object('page',0,'noise',null,'motion',null,'segments',jsonb_build_array(pg_temp.part(0,-6000,2))))),
 ('twice_on_page', jsonb_build_array(jsonb_build_object('page',0,'noise',null,'motion',null,'segments',jsonb_build_array(pg_temp.part(0,3000,2),pg_temp.part(0,3000,2))))),
 ('no_segments', jsonb_build_array(jsonb_build_object('page',0,'noise',null,'motion',null,'segments',jsonb_build_array()))),
 ('not_array', '{"page":0}'::jsonb);

set local role authenticated;

-- Without consent nothing is stored.
set local request.jwt.claims to '{"sub":"b0000000-0000-0000-0000-000000000001","role":"authenticated"}';
select is(public.beta_reading_context('f0000000-0000-0000-0000-000000000001')->>'consent',null,'a reader who was never asked has no consent row');
select is((public.beta_reading_context('f0000000-0000-0000-0000-000000000001')->>'recordable')::boolean,true,'an accepted reader of an active share with text can be recorded');
select is((public.beta_reading_context('f0000000-0000-0000-0000-000000000002')->>'recordable')::boolean,false,'a share not yet active is not recordable');
select is((public.beta_reading_context('f0000000-0000-0000-0000-000000000003')->>'recordable')::boolean,false,'a share without text is not recordable');
select is((public.beta_reading_context('f0000000-0000-0000-0000-000000000003')->>'hasText')::boolean,false,'the reader is told the share has no text');
select is((public.beta_reading_context('f0000000-0000-0000-0000-000000000001')->>'hasText')::boolean,true,'a share with text says so');
select is(public.beta_reading_context('f0000000-0000-0000-0000-000000000001')->>'body','<p>Alpha beta</p><blockquote><p>Gamma <em>delta</em> epsilon zeta</p><p>Eta</p></blockquote>','the reader gets the share''s text');
select is(public.record_reading_session('f0000000-0000-0000-0000-000000000001',(select pages from payload where name='fast'),null),false,'a reader without consent is not recorded');
select throws_ok($$select count(*) from public.reading_sessions$$,'42501',null,'sessions cannot be read directly');
reset role;
select is((select count(*) from public.reading_sessions),0::bigint,'nothing is stored without consent');
set local role authenticated;

-- Standard consent without the microphone.
select lives_ok($$select public.set_reading_pattern_consent('standard',false)$$,'reader chooses standard consent');
select is(public.record_reading_session('f0000000-0000-0000-0000-000000000001',(select pages from payload where name='short'),0),false,'a session under five seconds is ignored');
select is(public.record_reading_session('f0000000-0000-0000-0000-000000000001',(select pages from payload where name='fast'),null),true,'a consenting reader is recorded');

-- What cannot be recorded, and malformed sessions.
select throws_ok($$select public.record_reading_session('f0000000-0000-0000-0000-000000000002',(select pages from payload where name='ok6s'),null)$$,'42501',null,'a share not yet active cannot be recorded');
select throws_ok($$select public.record_reading_session('f0000000-0000-0000-0000-000000000003',(select pages from payload where name='ok6s'),null)$$,'42501',null,'a share without text cannot be recorded');
select throws_ok($$select public.record_reading_session('c1000000-0000-0000-0000-000000000001',(select pages from payload where name='ok6s'),null)$$,'42501',null,'a manuscript cannot be recorded');
select throws_ok($$select public.record_reading_session('f0000000-0000-0000-0000-000000000001',(select pages from payload where name='bad_segment'),null)$$,'22023',null,'a paragraph outside the text is refused');
select throws_ok($$select public.record_reading_session('f0000000-0000-0000-0000-000000000001',(select pages from payload where name='bad_hash'),null)$$,'22023',null,'a paragraph whose hash is not the server''s is refused');
select throws_ok($$select public.record_reading_session('f0000000-0000-0000-0000-000000000001',(select pages from payload where name='bad_noise'),null)$$,'22023',null,'an unknown context value is refused');
select throws_ok($$select public.record_reading_session('f0000000-0000-0000-0000-000000000001',(select pages from payload where name='negative'),null)$$,'22023',null,'negative time is refused');
select throws_ok($$select public.record_reading_session('f0000000-0000-0000-0000-000000000001',(select pages from payload where name='twice_on_page'),null)$$,'22023',null,'a paragraph twice on one page is refused');
select throws_ok($$select public.record_reading_session('f0000000-0000-0000-0000-000000000001',(select pages from payload where name='no_segments'),null)$$,'22023',null,'a page without paragraphs is refused');
select throws_ok($$select public.record_reading_session('f0000000-0000-0000-0000-000000000001',(select pages from payload where name='not_array'),null)$$,'22023',null,'pages must be an array');

reset role;
select is((select count(*) from public.reading_sessions),1::bigint,'only the allowed session is stored');
select is((select jsonb_agg(p->'noise') from public.reading_sessions s, jsonb_array_elements(s.pages) p),'[null,null]'::jsonb,'noise stays empty per page when the microphone was not allowed');
select is((select jsonb_agg(p->>'motion') from public.reading_sessions s, jsonb_array_elements(s.pages) p),'["still","still"]'::jsonb,'motion is kept per page');
select is((select count(*)::int from information_schema.columns where table_name='reading_sessions' and column_name in ('segments','motion','noise')),0,'no session-level segments, motion or noise columns');
select is((select array_agg(x->>'ms' order by p->>'page', x->>'segment') from public.reading_sessions s, jsonb_array_elements(s.pages) p, jsonb_array_elements(p->'segments') x),array['2000','4000','4000','1000'],'a paragraph split over two pages is stored as a part on each');
select ok((select bool_and(length(x->>'hash')=64) from public.reading_sessions s, jsonb_array_elements(s.pages) p, jsonb_array_elements(p->'segments') x),'each paragraph part is stored with its text hash');
set local role authenticated;

-- The author: below 10 readers and no no-threshold reader, nothing is shown.
set local request.jwt.claims to '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated"}';
select is((public.get_beta_patterns('f0000000-0000-0000-0000-000000000001')->>'belowThreshold')::boolean,true,'below 10 readers the author gets belowThreshold');
select is((public.get_beta_patterns('f0000000-0000-0000-0000-000000000001')->>'readers')::int,0,'a standard reader alone is not counted');
select is(public.get_beta_patterns('f0000000-0000-0000-0000-000000000001')->'segments','[]'::jsonb,'no shading below the threshold');
select throws_ok($$select public.record_reading_session('f0000000-0000-0000-0000-000000000001',(select pages from payload where name='fast'),null)$$,'42501',null,'the author is not a beta reader of their own pages');
select is((public.beta_reading_context('f0000000-0000-0000-0000-000000000001')->>'recordable')::boolean,false,'the author''s own reading is not recordable');
select is((public.beta_reading_context('f0000000-0000-0000-0000-000000000001')->>'canSeePatterns')::boolean,true,'the author can open the patterns');

-- Two no-threshold readers with the microphone: one fast, one twice as slow who read it twice.
set local request.jwt.claims to '{"sub":"b0000000-0000-0000-0000-000000000002","role":"authenticated"}';
select public.set_reading_pattern_consent('no_threshold',true);
select is(public.record_reading_session('f0000000-0000-0000-0000-000000000001',(select pages from payload where name='fast'),null),true,'a no-threshold reader is recorded');
select throws_ok($$select public.get_beta_patterns('f0000000-0000-0000-0000-000000000001')$$,'42501',null,'another reader cannot see the patterns');
set local request.jwt.claims to '{"sub":"b0000000-0000-0000-0000-000000000003","role":"authenticated"}';
select public.set_reading_pattern_consent('no_threshold',true);
select public.record_reading_session('f0000000-0000-0000-0000-000000000001',(select pages from payload where name='slow'),1);
select public.record_reading_session('f0000000-0000-0000-0000-000000000001',(select pages from payload where name='slow'),1);

set local request.jwt.claims to '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated"}';
select set_config('test.patterns',public.get_beta_patterns('f0000000-0000-0000-0000-000000000001')::text,true);
select is((current_setting('test.patterns')::jsonb->>'belowThreshold')::boolean,true,'still below the threshold');
select is((current_setting('test.patterns')::jsonb->>'readers')::int,2,'each reader counts once however many sessions; only no-threshold readers below 10');
select is((select array_agg((x->>'linger')::int order by (x->>'segment')::int) from jsonb_array_elements(current_setting('test.patterns')::jsonb->'segments') x),array[0,4,0],
 'lingering is normalised by each reader''s own pace: the slow reader shows the same pattern');
select is((select array_agg((x->>'reread')::int order by (x->>'segment')::int) from jsonb_array_elements(current_setting('test.patterns')::jsonb->'segments') x),array[0,0,4],'rereads are a share of readers, in steps');
select is((select array_agg((x->>'stop')::int order by (x->>'segment')::int) from jsonb_array_elements(current_setting('test.patterns')::jsonb->'segments') x),array[0,4,0],'stopping is where readers left before the end');
select ok((select bool_and((x->>'uncertain')::boolean) from jsonb_array_elements(current_setting('test.patterns')::jsonb->'segments') x),'paragraphs seen by few readers are uncertain');
select ok(current_setting('test.patterns') !~ 'b0000000-','results carry no reader IDs');
select ok(current_setting('test.patterns') !~ '"ms"|"pace"|"index"|"share"','results carry no raw timings, indexes or shares');
select is((current_setting('test.patterns')::jsonb->'context'->'noise'->>'loud')::numeric,0.67,'context proportions are weighted by page');
select is(current_setting('test.patterns')::jsonb->'filters','["all"]'::jsonb,'no context filter is offered below the threshold');
select is((public.get_beta_patterns('f0000000-0000-0000-0000-000000000001','quiet')->>'belowThreshold')::boolean,true,'a filter below the threshold returns belowThreshold');
select is((public.get_beta_patterns('f0000000-0000-0000-0000-000000000001','quiet')->>'readers')::int,0,'a filter below the threshold shows no readers');
select throws_ok($$select public.get_beta_patterns('f0000000-0000-0000-0000-000000000001','sunny')$$,'22023',null,'an unknown filter is refused');
select is(current_setting('test.patterns')::jsonb->>'body','<p>Alpha beta</p><blockquote><p>Gamma <em>delta</em> epsilon zeta</p><p>Eta</p></blockquote>','patterns describe the share''s text');

-- Sharing with a publication.
set local request.jwt.claims to '{"sub":"a0000000-0000-0000-0000-000000000002","role":"authenticated"}';
select throws_ok($$select public.get_beta_patterns('f0000000-0000-0000-0000-000000000001')$$,'42501',null,'a publication sees nothing before a share');
select ok(not public.can_see_beta_patterns('f0000000-0000-0000-0000-000000000001'),'the publication is told it has no access');
select throws_ok($$select public.share_beta_patterns('f0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000002',true)$$,'42501',null,'only the author can share');
select throws_ok($$select public.set_reading_pattern_consent('standard',false)$$,'42501',null,'a publication cannot consent to reading patterns');
set local request.jwt.claims to '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated"}';
select lives_ok($$select public.share_beta_patterns('f0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000002',true)$$,'author shares with a publication');
select lives_ok($$select public.share_beta_patterns('f0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000002',true)$$,'sharing twice is idempotent');
select throws_ok($$select public.share_beta_patterns('f0000000-0000-0000-0000-000000000001','b0000000-0000-0000-0000-000000000003',true)$$,'42501',null,'patterns are shared only with a publication');
select throws_ok($$select public.share_beta_patterns('f0000000-0000-0000-0000-000000000003','a0000000-0000-0000-0000-000000000002',true)$$,'42501',null,'a share without text has no patterns to share');
select is(jsonb_array_length(public.get_beta_patterns('f0000000-0000-0000-0000-000000000001')->'shares'),1,'the author sees the current shares');
set local request.jwt.claims to '{"sub":"a0000000-0000-0000-0000-000000000002","role":"authenticated"}';
select is((public.get_beta_patterns('f0000000-0000-0000-0000-000000000001')->>'readers')::int,2,'a shared publication sees the same aggregate');
select is(public.get_beta_patterns('f0000000-0000-0000-0000-000000000001')->'shares','null'::jsonb,'a publication does not see the list of shares');
select is((select count(*) from public.pattern_shares),1::bigint,'the publication sees its own share');
set local request.jwt.claims to '{"sub":"a0000000-0000-0000-0000-000000000003","role":"authenticated"}';
select throws_ok($$select public.get_beta_patterns('f0000000-0000-0000-0000-000000000001')$$,'42501',null,'another publication sees nothing');
select is((select count(*) from public.pattern_shares),0::bigint,'another publication cannot list shares');
set local request.jwt.claims to '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated"}';
select lives_ok($$select public.share_beta_patterns('f0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000002',false)$$,'author stops sharing');
set local request.jwt.claims to '{"sub":"a0000000-0000-0000-0000-000000000002","role":"authenticated"}';
select throws_ok($$select public.get_beta_patterns('f0000000-0000-0000-0000-000000000001')$$,'42501',null,'after unsharing the publication sees nothing');

-- From 10 consenting readers, standard sessions count too: nine more standard readers, still and without noise.
reset role;
do $$
declare n int;
begin
 for n in 4..12 loop
  perform set_config('request.jwt.claims', json_build_object('sub','b0000000-0000-0000-0000-0000000000'||lpad(n::text,2,'0'),'role','authenticated')::text, true);
  set local role authenticated;
  perform public.set_reading_pattern_consent('standard',false);
  perform public.record_reading_session('f0000000-0000-0000-0000-000000000001',
   (select pages from payload where name='fast'),null);
  reset role;
 end loop;
end $$;
set local role authenticated;
set local request.jwt.claims to '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated"}';
select set_config('test.patterns',public.get_beta_patterns('f0000000-0000-0000-0000-000000000001')::text,true);
select is((current_setting('test.patterns')::jsonb->>'belowThreshold')::boolean,false,'12 consenting readers meet the threshold');
select is((current_setting('test.patterns')::jsonb->>'readers')::int,12,'standard and no-threshold readers count together, once each');
select ok(not (select bool_or((x->>'uncertain')::boolean) from jsonb_array_elements(current_setting('test.patterns')::jsonb->'segments') x),'paragraphs seen by enough readers are not uncertain');
select is((select array_agg((x->>'linger')::int order by (x->>'segment')::int) from jsonb_array_elements(current_setting('test.patterns')::jsonb->'segments') x),array[0,4,0],'medians across readers keep the pattern');
select ok(current_setting('test.patterns') !~ 'b0000000-','results above the threshold carry no reader IDs');
-- Eleven readers read on still phones (R1, R2, R4–R12); quiet, loud and moving stay below 10.
select is(current_setting('test.patterns')::jsonb->'filters','["all", "still"]'::jsonb,'only context filters with at least 10 readers are offered');
select is((public.get_beta_patterns('f0000000-0000-0000-0000-000000000001','still')->>'readers')::int,11,'a filter keeps the readers whose pages match');
select is((public.get_beta_patterns('f0000000-0000-0000-0000-000000000001','moving')->>'belowThreshold')::boolean,true,'a filter below 10 readers is below the threshold');

-- Only accepted readers are recorded; a revoked reader's earlier sessions still count.
set local request.jwt.claims to '{"sub":"b0000000-0000-0000-0000-000000000013","role":"authenticated"}';
select public.set_reading_pattern_consent('standard',false);
select throws_ok($$select public.record_reading_session('f0000000-0000-0000-0000-000000000001',(select pages from payload where name='ok6s'),null)$$,'42501',null,'an invited reader who has not accepted is not recorded');
select is(public.beta_reading_context('f0000000-0000-0000-0000-000000000001')->>'body',null,'an invited reader does not get the text');
set local request.jwt.claims to '{"sub":"b0000000-0000-0000-0000-000000000014","role":"authenticated"}';
select public.set_reading_pattern_consent('standard',false);
select throws_ok($$select public.record_reading_session('f0000000-0000-0000-0000-000000000001',(select pages from payload where name='ok6s'),null)$$,'42501',null,'a revoked reader is not recorded');
reset role;
update public.beta_share_readers set status='revoked', revoked_at=now() where share_id='f0000000-0000-0000-0000-000000000001' and reader_id='b0000000-0000-0000-0000-000000000012';
set local role authenticated;
set local request.jwt.claims to '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated"}';
select is((public.get_beta_patterns('f0000000-0000-0000-0000-000000000001')->>'readers')::int,12,'a reader revoked later still counts, so the author cannot tell who it was');

-- Opting out: collection stops; the reader may also delete what they read before.
set local request.jwt.claims to '{"sub":"b0000000-0000-0000-0000-000000000004","role":"authenticated"}';
select public.set_reading_pattern_consent('off',true);
select is((select noise_allowed from public.reading_consents where user_id='b0000000-0000-0000-0000-000000000004'),false,'turning consent off also turns the microphone off');
select is(public.record_reading_session('f0000000-0000-0000-0000-000000000001',(select pages from payload where name='ok6s'),null),false,'after opting out nothing new is recorded');
select is((select count(*) from public.reading_consents),1::bigint,'a reader sees only their own consent');
set local request.jwt.claims to '{"sub":"b0000000-0000-0000-0000-000000000005","role":"authenticated"}';
select public.set_reading_pattern_consent('off',false,true);
reset role;
select is((select count(*) from public.reading_sessions where reader_id='b0000000-0000-0000-0000-000000000004'),1::bigint,'opting out keeps earlier sessions by default');
select is((select count(*) from public.reading_sessions where reader_id='b0000000-0000-0000-0000-000000000005'),0::bigint,'opting out with deletion removes the reader''s sessions');

-- Retention: sessions older than 12 months are deleted.
update public.reading_sessions set created_at = now() - interval '13 months' where reader_id='b0000000-0000-0000-0000-000000000006';
select is(public.purge_old_reading_sessions(),1,'the purge deletes sessions older than 12 months');
select is((select count(*) from public.reading_sessions where reader_id='b0000000-0000-0000-0000-000000000006'),0::bigint,'the old session is gone');
select is((select count(*) from public.reading_sessions),11::bigint,'recent sessions stay');
-- The local stack has pg_cron; the migration schedules the purge there.
select is((select count(*)::int from cron.job where jobname='purge-reading-sessions'),1,'the purge is scheduled daily');
set local role authenticated;
select throws_ok($$select public.purge_old_reading_sessions()$$,'42501',null,'the app cannot run the purge');

-- No direct writes from the app.
select throws_ok($$select public.save_beta_text('f0000000-0000-0000-0000-000000000002','<p>x</p>')$$,'42501',null,'only the gateway saves a share''s text');
select throws_ok($$select count(*) from public.beta_share_texts$$,'42501',null,'share texts are not read directly');
-- Excerpts are no longer recorded.
select is((select count(*)::int from pg_proc where proname in ('get_excerpt_patterns','reading_patterns_context','share_excerpt_patterns','excerpt_records_patterns','can_see_excerpt_patterns')),0,'the excerpt pattern functions are gone');
select throws_ok($$insert into public.reading_consents(user_id,level) values ('b0000000-0000-0000-0000-000000000001','no_threshold')$$,'42501',null,'consent is written only through the function');
select throws_ok($$insert into public.pattern_shares(share_id,publisher_id) values ('f0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000003')$$,'42501',null,'shares are written only through the function');
reset role;

select * from finish();
rollback;
