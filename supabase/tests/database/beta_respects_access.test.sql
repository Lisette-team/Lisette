begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
-- Author, two publications that require excerpt approval, invited readers, an outsider.
insert into auth.users (id,email,raw_user_meta_data) values
 ('b1000000-0000-0000-0000-000000000001','beta-author@test.local','{"display_name":"Author"}'),
 ('b1000000-0000-0000-0000-000000000002','beta-pub1@test.local','{"display_name":"P1","account_kind":"publisher","publisher_kind":"publishing_house"}'),
 ('b1000000-0000-0000-0000-000000000003','beta-pub2@test.local','{"display_name":"P2","account_kind":"publisher","publisher_kind":"publishing_house"}'),
 ('b1000000-0000-0000-0000-000000000004','beta-reader@test.local','{"display_name":"Reader"}'),
 ('b1000000-0000-0000-0000-000000000005','beta-second@test.local','{"display_name":"Second"}'),
 ('b1000000-0000-0000-0000-000000000006','beta-outsider@test.local','{"display_name":"Outsider"}');
update public.profiles set author_enabled=true where id='b1000000-0000-0000-0000-000000000001';
insert into public.works (id,title,owner_id,source,visibility) values
 ('b2000000-0000-0000-0000-000000000001','Beta work','b1000000-0000-0000-0000-000000000001','author','private'),
 ('b2000000-0000-0000-0000-000000000002','Free work','b1000000-0000-0000-0000-000000000001','author','private');
insert into public.manuscript_versions (id,work_id,storage_path,sha256,byte_size,page_count) values
 ('b3000000-0000-0000-0000-000000000001','b2000000-0000-0000-0000-000000000001','beta/one.pdf',repeat('b',64),100,10),
 ('b3000000-0000-0000-0000-000000000002','b2000000-0000-0000-0000-000000000002','beta/two.pdf',repeat('c',64),100,4);
insert into public.calls (id,publisher_id,title,opens_at,accepted_languages) values
 ('b4000000-0000-0000-0000-000000000001','b1000000-0000-0000-0000-000000000002','P1',now(),'{ro}'),
 ('b4000000-0000-0000-0000-000000000002','b1000000-0000-0000-0000-000000000003','P2',now(),'{ro}');
insert into public.submissions (id,author_id,work_id,version_id,publisher_id,call_id,contact_email,contact_phone,rights_declared_at,contact_consent_at,accepted_policy,idempotency_key) values
 ('b5000000-0000-0000-0000-000000000001','b1000000-0000-0000-0000-000000000001','b2000000-0000-0000-0000-000000000001','b3000000-0000-0000-0000-000000000001','b1000000-0000-0000-0000-000000000002','b4000000-0000-0000-0000-000000000001','a@test.local','123',now(),now(),'{"sharing_policy":"synopsis_and_excerpt_approval"}',gen_random_uuid()),
 ('b5000000-0000-0000-0000-000000000002','b1000000-0000-0000-0000-000000000001','b2000000-0000-0000-0000-000000000001','b3000000-0000-0000-0000-000000000001','b1000000-0000-0000-0000-000000000003','b4000000-0000-0000-0000-000000000002','a@test.local','123',now(),now(),'{"sharing_policy":"synopsis_approval"}',gen_random_uuid());

set local role authenticated;
set local request.jwt.claims to '{"sub":"b1000000-0000-0000-0000-000000000001","role":"authenticated"}';
select set_config('test.contents',(select count(*)::text from public.contents),true);

-- Creation rules.
select throws_ok($$select public.create_beta_share('b2000000-0000-0000-0000-000000000001','b3000000-0000-0000-0000-000000000001','{[9,12)}','{b1000000-0000-0000-0000-000000000004}')$$,'P0001','invalid_pages','pages must lie inside the version');
select throws_ok($$select public.create_beta_share('b2000000-0000-0000-0000-000000000001','b3000000-0000-0000-0000-000000000002','{[1,2)}','{b1000000-0000-0000-0000-000000000004}')$$,'P0001','invalid_version','version must belong to the work');
select throws_ok($$select public.create_beta_share('b2000000-0000-0000-0000-000000000001','b3000000-0000-0000-0000-000000000001','{[1,2)}','{b1000000-0000-0000-0000-000000000002}')$$,'P0001','invalid_readers','a publication cannot be a beta-reader');
select throws_ok($$select public.create_beta_share('b2000000-0000-0000-0000-000000000001','b3000000-0000-0000-0000-000000000001','{[1,2)}','{b1000000-0000-0000-0000-000000000001}')$$,'P0001','invalid_readers','the author cannot invite themselves');
select throws_ok($$select public.create_beta_share('b2000000-0000-0000-0000-000000000001','b3000000-0000-0000-0000-000000000001','{[1,2)}','{}')$$,'P0001','invalid_readers','at least one reader');

-- A pending approval blocks the share.
select set_config('test.share',public.create_beta_share('b2000000-0000-0000-0000-000000000001','b3000000-0000-0000-0000-000000000001','{[1,3),[5,7)}',
 '{b1000000-0000-0000-0000-000000000004,b1000000-0000-0000-0000-000000000005}')::text,true);
select is((select count(*) from public.sharing_decisions d join public.sharing_requests r on r.id=d.request_id where r.beta_share_id=current_setting('test.share')::uuid),1::bigint,
 'only the publication whose accepted policy covers excerpts must approve');
select is((select count(*)::text from public.contents),current_setting('test.contents'),'beta content never enters contents, so it is absent from search, reshares and work pages');
select throws_ok($$select derived_path from public.beta_shares$$,'42501',null,'the derived file path is not readable by clients');
reset role;
select public.attach_beta_pages(current_setting('test.share')::uuid,'b1000000-0000-0000-0000-000000000001/beta/test.pdf');
select is((select count(*) from public.domain_events where kind='beta_shared' and subject_id=current_setting('test.share')::uuid),0::bigint,'no invitation is sent while an approval is pending');
set local role authenticated;
set local request.jwt.claims to '{"sub":"b1000000-0000-0000-0000-000000000004","role":"authenticated"}';
select ok(not public.can_read_beta_share(current_setting('test.share')::uuid),'a pending approval blocks the reader');
select is((select count(*) from public.beta_shares where id=current_setting('test.share')::uuid),0::bigint,'the reader does not see a pending share');
select throws_ok(format('select public.respond_beta_invite(%L,true)',current_setting('test.share')),'42501',null,'a pending share cannot be accepted');

-- The publication can read the exact pages before deciding, then approves.
set local request.jwt.claims to '{"sub":"b1000000-0000-0000-0000-000000000002","role":"authenticated"}';
select ok(public.can_read_beta_share(current_setting('test.share')::uuid),'the approving publication reads the selected pages');
select is(jsonb_array_length(public.beta_approval_requests()),1,'the publication sees the beta request it must decide');
select public.decide_sharing((select id from public.sharing_requests where beta_share_id=current_setting('test.share')::uuid),'b5000000-0000-0000-0000-000000000001',true);
reset role;
select is((select array_agg(recipient_ids[1] order by recipient_ids[1]) from public.domain_events where kind='beta_shared' and subject_id=current_setting('test.share')::uuid),
 '{b1000000-0000-0000-0000-000000000004,b1000000-0000-0000-0000-000000000005}'::uuid[],'approval sends one in-app invitation per reader');
set local role authenticated;

-- Only accepted, invited readers read; others get nothing.
set local request.jwt.claims to '{"sub":"b1000000-0000-0000-0000-000000000004","role":"authenticated"}';
select ok(not public.can_read_beta_share(current_setting('test.share')::uuid),'an invited reader must accept first');
select is((public.beta_invitations()->0->>'status'),'invited','the reader sees the invitation');
select is((public.beta_invitations()->0->'pageRanges'),'[[1,2],[5,6]]'::jsonb,'the invitation names only the granted pages');
select public.respond_beta_invite(current_setting('test.share')::uuid,true);
select ok(public.can_read_beta_share(current_setting('test.share')::uuid),'an accepted reader reads the granted pages');
set local request.jwt.claims to '{"sub":"b1000000-0000-0000-0000-000000000005","role":"authenticated"}';
select public.respond_beta_invite(current_setting('test.share')::uuid,false);
select ok(not public.can_read_beta_share(current_setting('test.share')::uuid),'a reader who declined cannot read');
select throws_ok(format('select public.respond_beta_invite(%L,true)',current_setting('test.share')),'P0001','already_decided','a decision on an invitation is final');
set local request.jwt.claims to '{"sub":"b1000000-0000-0000-0000-000000000006","role":"authenticated"}';
select ok(not public.can_read_beta_share(current_setting('test.share')::uuid),'a non-invited account cannot read');
select is((select count(*) from public.beta_shares),0::bigint,'a non-invited account sees no beta share');
select is((select count(*) from public.beta_share_readers),0::bigint,'a non-invited account sees no reader rows');
select throws_ok(format('select public.revoke_beta_share(%L,null)',current_setting('test.share')),'42501',null,'only the author revokes');

-- Revocation ends access.
set local request.jwt.claims to '{"sub":"b1000000-0000-0000-0000-000000000001","role":"authenticated"}';
select is(jsonb_array_length(public.beta_workspace('b2000000-0000-0000-0000-000000000001')->'shares'->0->'readers'),2,'the author sees every invite state');
select public.revoke_beta_share(current_setting('test.share')::uuid,'b1000000-0000-0000-0000-000000000004');
set local request.jwt.claims to '{"sub":"b1000000-0000-0000-0000-000000000004","role":"authenticated"}';
select ok(not public.can_read_beta_share(current_setting('test.share')::uuid),'revocation ends the reader''s access');
select is((public.beta_invitations()->0->>'status'),'revoked','the reader sees that access ended');

-- Without applicable restrictions, the share is active as soon as its pages exist.
set local request.jwt.claims to '{"sub":"b1000000-0000-0000-0000-000000000001","role":"authenticated"}';
select set_config('test.free',public.create_beta_share('b2000000-0000-0000-0000-000000000002','b3000000-0000-0000-0000-000000000002','{[1,5)}','{b1000000-0000-0000-0000-000000000004}')::text,true);
reset role;
select public.attach_beta_pages(current_setting('test.free')::uuid,'b1000000-0000-0000-0000-000000000001/beta/free.pdf');
select ok((select activated_at is not null from public.beta_shares where id=current_setting('test.free')::uuid),'a whole manuscript can be shared with beta-readers when no approval applies');
select ok(not has_function_privilege('authenticated','public.attach_beta_pages(uuid,text)','execute'),'only the server attaches generated pages');

-- Withdrawal ends a pending restriction and activates the share.
set local role authenticated;
set local request.jwt.claims to '{"sub":"b1000000-0000-0000-0000-000000000001","role":"authenticated"}';
select set_config('test.pending',public.create_beta_share('b2000000-0000-0000-0000-000000000001','b3000000-0000-0000-0000-000000000001','{[2,3)}','{b1000000-0000-0000-0000-000000000005}')::text,true);
reset role;
select public.attach_beta_pages(current_setting('test.pending')::uuid,'b1000000-0000-0000-0000-000000000001/beta/pending.pdf');
select ok((select activated_at is null from public.beta_shares where id=current_setting('test.pending')::uuid),'a new share waits for approval');
set local role authenticated;
select public.withdraw_submission('b5000000-0000-0000-0000-000000000001');
reset role;
select ok((select activated_at is not null from public.beta_shares where id=current_setting('test.pending')::uuid),'withdrawing the restricting submission activates the share');
select * from finish();
rollback;
