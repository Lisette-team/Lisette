create table public.literary_entries (
 id uuid primary key default gen_random_uuid(),
 author_id uuid not null references public.profiles,
 call_id uuid not null references public.calls,
 request_key uuid not null,
 identity jsonb not null,
 answers jsonb not null,
 created_at timestamptz not null default now(),
 unique(author_id,call_id)
);
alter table public.literary_entries enable row level security;
alter table public.submissions add column entry_id uuid references public.literary_entries,
 add column creation_type text, alter column contact_email drop not null, alter column contact_phone drop not null;
create index submissions_entry on public.submissions(entry_id) where entry_id is not null;
create policy entry_children_private on public.submissions as restrictive for select
 using (entry_id is null or author_id=auth.uid());

create table public.entry_files (
 id uuid primary key default gen_random_uuid(),
 submission_id uuid not null references public.submissions,
 kind text not null,
 storage_path text not null
);
alter table public.entry_files enable row level security;

-- A configured call cannot be entered through an older client one work at a time.
create function public.require_literary_entry() returns trigger language plpgsql set search_path='' as $$
begin
 if new.entry_id is null and exists(select from public.calls where id=new.call_id and announcement is not null)
 then raise exception 'entry_required'; end if;
 return new;
end $$;
create trigger require_entry before insert on public.submissions for each row execute function public.require_literary_entry();

-- Keep the existing detail implementation for older submissions and the writer's own history.
alter function public.submission_detail(uuid) rename to legacy_submission_detail;
revoke all on function public.legacy_submission_detail(uuid) from public, anon, authenticated;
create function public.submission_detail(submission_id uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select public.legacy_submission_detail(s.id) from public.submissions s where s.id=submission_id
 and (s.entry_id is null or s.author_id=auth.uid())
$$;
revoke all on function public.submission_detail(uuid) from public, anon;
grant execute on function public.submission_detail(uuid) to authenticated;

create function public.send_literary_entry(call_id uuid, works jsonb, answers jsonb, accepted boolean, request_key uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare
 writer uuid:=auth.uid(); c public.calls; pr public.profiles; pc public.private_contacts;
 existing public.literary_entries; entry uuid; sub uuid; item jsonb; version public.manuscript_versions;
 identity jsonb; fields jsonb; rules jsonb; conditions jsonb; rule jsonb; reason text; key text;
 file_path text; policy text; extra jsonb; work_genre uuid;
begin
 select * into pr from public.profiles where id=writer and author_enabled;
 if pr.id is null then raise exception 'not_author'; end if;
 select * into c from public.calls where id=send_literary_entry.call_id for share;
 -- Serialize concurrent sends by the same writer. Different writers can enter concurrently.
 perform pg_advisory_xact_lock(hashtextextended(writer::text,0));
 select * into existing from public.literary_entries e where e.author_id=writer and e.call_id=c.id;
 if existing.id is not null then
   if existing.request_key=request_key then return existing.id; end if;
   raise exception 'already_entered';
 end if;
 if c.announcement is null or not public.call_is_open(c) then raise exception 'call_not_open'; end if;
 if accepted is not true then raise exception 'missing_consent'; end if;
 if jsonb_typeof(works) is distinct from 'array' or jsonb_array_length(works)=0 then raise exception 'missing_work'; end if;
 fields:=c.announcement->'author'; rules:=c.announcement->'works'; conditions:=c.announcement->'conditions';
 select * into pc from public.private_contacts where user_id=writer;
 identity:=jsonb_strip_nulls(jsonb_build_object(
   'name',case when fields ? 'name' then pr.display_name end,
   'profile',case when fields ? 'name' then writer end,
   'penName',case when fields ? 'penName' then nullif(trim(pr.pen_name),'') end,
   'phone',case when fields ? 'phone' then pc.phone end,
   'email',case when fields ? 'email' then pc.contact_email end));
 foreach key in array array['name','penName','email','phone'] loop
   if fields ? key and not identity ? key then raise exception 'missing_%',key; end if;
 end loop;
 extra:='{}';
 foreach key in array array['authorIntro','age','location','debut','letter'] loop
   if (key='authorIntro' and c.req_author_intro) or nullif(trim(conditions->>key),'') is not null then
     if nullif(trim(answers->>key),'') is null then raise exception 'missing_material'; end if;
     extra:=extra||jsonb_build_object(key,answers->>key);
   end if;
 end loop;
 select sharing_policy::text into policy from public.publishers where id=c.publisher_id;
 insert into public.literary_entries(author_id,call_id,request_key,identity,answers)
 values(writer,c.id,request_key,identity,extra) returning id into entry;
 for item in select value from jsonb_array_elements(works) loop
   select v.* into version from public.manuscript_versions v join public.works w on w.id=v.work_id
    where v.id=(item->>'version')::uuid and w.owner_id=writer;
   if version.id is null then raise exception 'not_owner'; end if;
   reason:=public.submission_block_reason(writer,version.work_id,c,clock_timestamp());
   if reason is not null then raise exception '%',reason; end if;
   if jsonb_array_length(rules)>0 then
    select r into rule from jsonb_array_elements(rules) r where r->>'creation'=item->>'creation';
    if rule is null or (select count(*) from jsonb_array_elements(works) x where x->>'creation'=item->>'creation') >
        (rule->>'maximum')::numeric then raise exception 'invalid_creation'; end if;
    if nullif(rule->>'minimumLength','') is not null or nullif(rule->>'maximumLength','') is not null then
      if coalesce(item->>'length','') !~ '^[1-9][0-9]*$'
       or (item->>'length')::numeric < nullif(rule->>'minimumLength','')::numeric
       or (item->>'length')::numeric > nullif(rule->>'maximumLength','')::numeric then raise exception 'invalid_length'; end if;
    end if;
   end if;
   work_genre:=nullif(item->>'genre','')::uuid;
   if (c.req_genre and work_genre is null) or (work_genre is not null and exists(select from public.call_genres where call_genres.call_id=c.id)
      and not exists(select from public.call_genres where call_genres.call_id=c.id and genre_id=work_genre)) then raise exception 'invalid_genre'; end if;
   insert into public.submissions(author_id,work_id,version_id,publisher_id,call_id,genre_id,entry_id,creation_type,
     contact_email,contact_phone,rights_declared_at,contact_consent_at,accepted_policy,idempotency_key)
    values(writer,version.work_id,version.id,c.publisher_id,c.id,work_genre,entry,item->>'creation',identity->>'email',identity->>'phone',
      now(),now(),jsonb_build_object('sharing_policy',policy,'announcement',c.announcement,'length',item->>'length'),gen_random_uuid()) returning id into sub;
   insert into public.submission_status_history(submission_id,to_status,changed_by) values(sub,'submitted',writer);
   if c.req_full_manuscript then insert into public.entry_files(submission_id,kind,storage_path) values(sub,'manuscript',version.storage_path); end if;
   foreach key in array array['synopsis','sample','chapters','documents','portfolio'] loop
    if (key='synopsis' and c.req_synopsis) or (key='sample' and c.req_sample) or (key='portfolio' and fields ? key)
      or nullif(trim(conditions->>key),'') is not null then
     file_path:=case when key in ('portfolio','documents') then answers->>key else item->>key end;
     if file_path is null or file_path not like writer::text||'/materials/%' or not exists(select from storage.objects where bucket_id='manuscripts' and name=file_path)
        then raise exception 'missing_material'; end if;
     insert into public.entry_files(submission_id,kind,storage_path) values(sub,key,file_path);
    end if;
   end loop;
 end loop;
 return entry;
end $$;

create function public.literary_entries() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'title',c.title,'identity',e.identity,'answers',e.answers,'works',
 (select jsonb_agg(jsonb_build_object('title',w.title,'creation',s.creation_type,'status',s.status,'files',
 (select coalesce(jsonb_agg(jsonb_build_object('id',f.id,'kind',f.kind)),'[]') from public.entry_files f
 where f.submission_id=s.id and s.status in ('submitted','in_review','on_hold','selected')))) from public.submissions s join public.works w on w.id=s.work_id where s.entry_id=e.id),
 'opened',exists(select from public.submissions s join public.submission_inbox i on i.submission_id=s.id where s.entry_id=e.id))
 order by e.created_at desc),'[]') from public.literary_entries e join public.calls c on c.id=e.call_id where c.publisher_id=auth.uid()
$$;
-- Only the gateway can resolve an opaque file ID to a path after authenticating the reader.
create function public.entry_file_path(file_id uuid, reader_id uuid) returns text language plpgsql security definer set search_path='' as $$
declare file public.entry_files;
begin
 select f.* into file from public.entry_files f join public.submissions s on s.id=f.submission_id where f.id=file_id
 and s.publisher_id=reader_id and s.status in ('submitted','in_review','on_hold','selected') for share of s;
 if file.id is null then return null; end if;
 insert into public.submission_inbox(submission_id,opened_at) values(file.submission_id,now()) on conflict do nothing;
 return file.storage_path;
end $$;
revoke all on function public.entry_file_path(uuid,uuid) from public,anon,authenticated;
grant execute on function public.entry_file_path(uuid,uuid) to service_role;
revoke all on function public.send_literary_entry, public.literary_entries() from public,anon;
grant execute on function public.send_literary_entry, public.literary_entries() to authenticated;

create function public.check_published_announcement() returns trigger language plpgsql set search_path='' as $$
declare a jsonb:=new.announcement; rule jsonb;
begin
 if new.published_at is null or a is null then return new; end if;
 if jsonb_typeof(a->'author') is distinct from 'array' or not ((a->'author') ?| array['name','penName'])
   or not ((a->'author') ?| array['email','phone']) then raise exception 'missing_identity_fields'; end if;
 if jsonb_typeof(a->'works') is distinct from 'array' or jsonb_array_length(a->'works')=0 or jsonb_typeof(a->'conditions') is distinct from 'object'
    or (a->>'reward' is not null and trim(a->>'reward')='') then raise exception 'invalid_announcement'; end if;
 for rule in select value from jsonb_array_elements(a->'works') loop
   if nullif(trim(rule->>'creation'),'') is null or coalesce(rule->>'maximum','') !~ '^[1-9][0-9]*$'
      or coalesce(rule->>'minimumLength','') !~ '^([1-9][0-9]*)?$' or coalesce(rule->>'maximumLength','') !~ '^([1-9][0-9]*)?$'
      or nullif(rule->>'minimumLength','')::numeric > nullif(rule->>'maximumLength','')::numeric
      or (select count(*) from jsonb_array_elements(a->'works') r where lower(trim(r->>'creation'))=lower(trim(rule->>'creation'))) > 1
      then raise exception 'invalid_creation'; end if;
 end loop;
 return new;
end $$;
create trigger check_published_announcement before insert or update of announcement,published_at on public.calls
 for each row execute function public.check_published_announcement();
