-- Reading patterns move from public excerpts to pages shared with beta readers (decided 2026-12-17;
-- docs/superpowers/specs/2026-12-17-beta-reading-patterns-design.md). Public excerpts are no longer
-- recorded. A beta share's pages are turned into paragraphs once, by the gateway, with the same
-- extractor as the reader's text mode, and stored as <p>/<h3> HTML so text_paragraphs, the hashes and
-- the app's paragraph split work unchanged. Signals, consents, threshold and report stay the same.

-- The extracted text of a share's pages: '' when the PDF has no text (a scanned manuscript). Written once.
create table public.beta_share_texts (
 share_id uuid primary key references public.beta_shares(id) on delete cascade,
 body text not null,
 created_at timestamptz not null default now()
);
alter table public.beta_share_texts enable row level security;
revoke all on public.beta_share_texts from anon, authenticated;

-- Called by the gateway (service role) after extracting the derived PDF's text. A share's text never changes.
create function public.save_beta_text(share_id uuid, body text) returns void
language sql security definer set search_path = '' as $$
 insert into public.beta_share_texts (share_id, body) values (save_beta_text.share_id, coalesce(save_beta_text.body, ''))
 on conflict (share_id) do nothing;
$$;

-- The excerpt functions go; their sessions and shares are prototype data and cannot move to a share.
drop function if exists public.get_excerpt_patterns(uuid, text);
drop function if exists public.share_excerpt_patterns(uuid, uuid, boolean);
drop function if exists public.reading_patterns_context(uuid);
drop function if exists public.record_reading_session(uuid, uuid, jsonb, integer, boolean);
drop function if exists public.record_reading_session(uuid, uuid, jsonb, integer);
drop function if exists public.can_see_excerpt_patterns(uuid);
drop function if exists public.excerpt_records_patterns(uuid);

delete from public.reading_sessions;
alter table public.reading_sessions drop column excerpt_id, drop column text_version_id,
 add column share_id uuid not null references public.beta_shares(id) on delete cascade;
create index reading_sessions_share_idx on public.reading_sessions(share_id);

drop policy if exists pattern_shares_select on public.pattern_shares;
delete from public.pattern_shares;
alter table public.pattern_shares drop constraint pattern_shares_pkey, drop column excerpt_id,
 add column share_id uuid not null references public.beta_shares(id) on delete cascade,
 add primary key (share_id, publisher_id);
create policy pattern_shares_select on public.pattern_shares for select to authenticated using (
 publisher_id = auth.uid()
 or exists (select 1 from public.beta_shares b join public.works w on w.id = b.work_id where b.id = share_id and w.owner_id = auth.uid()));

-- A share whose reading can be recorded: active, with text.
create function public.beta_records_patterns(share_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
 select exists (
  select 1 from public.beta_shares b join public.beta_share_texts t on t.share_id = b.id
  where b.id = beta_records_patterns.share_id and b.activated_at is not null and t.body <> '')
$$;

-- An accepted, unrevoked reader of an active share whose author has not blocked them (or been blocked).
create function public.is_beta_reader(share_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
 select auth.uid() is not null and exists (
  select 1 from public.beta_shares b join public.works w on w.id = b.work_id
  join public.beta_share_readers r on r.share_id = b.id
  where b.id = is_beta_reader.share_id and b.activated_at is not null and r.reader_id = auth.uid()
  and r.status = 'accepted' and w.owner_id <> auth.uid() and not public.is_blocked(auth.uid(), w.owner_id))
$$;

-- Same checks as before (see 20261123180000_reading_patterns.sql), against the share's text.
create function public.record_reading_session(share_id uuid, pages jsonb, stop_segment integer default null,
 used_camera boolean default false) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
 consent public.reading_consents;
 body text;
 total integer;
 page jsonb;
 item jsonb;
 seen_pages integer[] := '{}';
 seen_segments integer[];
 total_ms bigint := 0;
 expected text;
begin
 if auth.uid() is null then raise exception 'not_allowed' using errcode = '42501'; end if;
 if not public.beta_records_patterns(record_reading_session.share_id) or not public.is_beta_reader(record_reading_session.share_id) then
  raise exception 'not_recordable' using errcode = '42501';
 end if;
 select * into consent from public.reading_consents rc where rc.user_id = auth.uid();
 if consent is null or consent.level = 'off' then return false; end if;

 select t.body into body from public.beta_share_texts t where t.share_id = record_reading_session.share_id;
 select count(*) into total from public.text_paragraphs(body) p;
 if jsonb_typeof(record_reading_session.pages) is distinct from 'array'
  or jsonb_array_length(record_reading_session.pages) > 2000
  or (record_reading_session.stop_segment is not null and record_reading_session.stop_segment not between 0 and total - 1) then
  raise exception 'invalid_pages' using errcode = '22023';
 end if;
 for page in select value from jsonb_array_elements(record_reading_session.pages) loop
  if jsonb_typeof(page) is distinct from 'object'
   or jsonb_typeof(page->'page') is distinct from 'number' or (page->>'page') !~ '^\d{1,6}$' or (page->>'page')::int = any(seen_pages)
   or jsonb_typeof(page->'noise') not in ('null', 'string') or coalesce(page->>'noise', 'quiet') not in ('quiet', 'moderate', 'loud')
   or jsonb_typeof(page->'motion') not in ('null', 'string') or coalesce(page->>'motion', 'still') not in ('still', 'moving')
   or jsonb_typeof(page->'segments') is distinct from 'array' or jsonb_array_length(page->'segments') not between 1 and greatest(total, 1) then
   raise exception 'invalid_pages' using errcode = '22023';
  end if;
  seen_pages := seen_pages || (page->>'page')::int;
  seen_segments := '{}';
  for item in select value from jsonb_array_elements(page->'segments') loop
   if jsonb_typeof(item) is distinct from 'object'
    or jsonb_typeof(item->'segment') is distinct from 'number' or jsonb_typeof(item->'ms') is distinct from 'number'
    or jsonb_typeof(item->'words') is distinct from 'number' or jsonb_typeof(item->'revisits') is distinct from 'number'
    or jsonb_typeof(item->'hash') is distinct from 'string'
    or (item->>'segment') !~ '^\d{1,6}$' or (item->>'ms') !~ '^\d{1,7}$' or (item->>'words') !~ '^\d{1,6}$' or (item->>'revisits') !~ '^\d{1,4}$'
    or (item->>'ms')::int > 3600000
    or (item->>'segment')::int >= total or (item->>'segment')::int = any(seen_segments) then
    raise exception 'invalid_pages' using errcode = '22023';
   end if;
   select p.hash into expected from public.text_paragraphs(body) p where p.segment = (item->>'segment')::int;
   if item->>'hash' is distinct from expected then raise exception 'invalid_pages' using errcode = '22023'; end if;
   seen_segments := seen_segments || (item->>'segment')::int;
   total_ms := total_ms + (item->>'ms')::bigint;
  end loop;
 end loop;
 -- Sessions under five seconds of active reading are ignored.
 if total_ms < 5000 then return false; end if;

 insert into public.reading_sessions (reader_id, share_id, consent_level, pages, stop_segment, used_camera)
 values (auth.uid(), record_reading_session.share_id, consent.level,
  (select coalesce(jsonb_agg(jsonb_build_object('page', (x->>'page')::int,
    -- The level enters only when the reader allowed the microphone.
    'noise', case when consent.noise_allowed then x->>'noise' end, 'motion', x->>'motion',
    'segments', x->'segments') order by (x->>'page')::int), '[]'::jsonb)
   from jsonb_array_elements(record_reading_session.pages) x),
  record_reading_session.stop_segment,
  -- The camera counts only when the reader allowed it.
  coalesce(record_reading_session.used_camera, false) and coalesce(consent.camera_allowed, false));
 return true;
end $$;

-- The share's author, or a publication the author shared these patterns with.
create function public.can_see_beta_patterns(share_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
 select auth.uid() is not null and public.beta_records_patterns(can_see_beta_patterns.share_id) and (
  exists (select 1 from public.beta_shares b join public.works w on w.id = b.work_id where b.id = can_see_beta_patterns.share_id and w.owner_id = auth.uid())
  or exists (select 1 from public.pattern_shares s join public.beta_shares b on b.id = s.share_id join public.works w on w.id = b.work_id
   where s.share_id = can_see_beta_patterns.share_id and s.publisher_id = auth.uid() and not public.is_blocked(auth.uid(), w.owner_id)))
$$;

-- The aggregate, exactly as get_excerpt_patterns computed it (see 20261123180000_reading_patterns.sql),
-- over the share's fixed text. Never reader IDs, names, per-reader rows or raw numbers.
create function public.get_beta_patterns(share_id uuid, context_filter text default 'all') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
 text_body text;
 owner boolean;
 f text := coalesce(get_beta_patterns.context_filter, 'all');
 result jsonb;
begin
 if not public.can_see_beta_patterns(get_beta_patterns.share_id) then
  raise exception 'not_allowed' using errcode = '42501';
 end if;
 if f not in ('all', 'quiet', 'moderate', 'loud', 'still', 'moving') then
  raise exception 'invalid_filter' using errcode = '22023';
 end if;
 select t.body into text_body from public.beta_share_texts t where t.share_id = get_beta_patterns.share_id;
 owner := exists (select 1 from public.beta_shares b join public.works w on w.id = b.work_id where b.id = get_beta_patterns.share_id and w.owner_id = auth.uid());

 with cur as (
  select p.segment, p.hash, p.words from public.text_paragraphs(text_body) p),
 parts as (
  select s.id as sid, s.reader_id, s.consent_level, s.stop_segment, (pg->>'page')::int as page,
   pg->>'noise' as noise, pg->>'motion' as motion, (x->>'segment')::int as old_segment, x->>'hash' as hash,
   (x->>'ms')::numeric as ms, (x->>'words')::numeric as words, (x->>'revisits')::int as revisits
  from public.reading_sessions s
  cross join lateral jsonb_array_elements(s.pages) pg
  cross join lateral jsonb_array_elements(pg->'segments') x
  where s.share_id = get_beta_patterns.share_id),
 matched as (
  select p.*, c.segment, c.words as cur_words
  from parts p
  cross join lateral (select c.segment, c.words from cur c where c.hash = p.hash
   order by (c.segment = p.old_segment) desc, c.segment limit 1) c),
 obs as (select m.* from matched m where f = 'all' or m.noise = f or m.motion = f),
 filtered as (select count(distinct reader_id) as readers from obs),
 inc as (
  select o.* from obs o cross join filtered fr
  where fr.readers >= 10 or (f = 'all' and o.consent_level = 'no_threshold')),
 readers as (select count(distinct reader_id) as n from inc),
 pace as (
  select q.reader_id, percentile_cont(0.5) within group (order by q.pace) as pace from (
   select p.reader_id, p.sid, p.page, sum(p.words) / sum(p.ms) as pace
   from parts p where p.reader_id in (select reader_id from inc)
   group by p.reader_id, p.sid, p.page having sum(p.ms) >= 1000 and sum(p.words) > 0) q
  group by q.reader_id),
 per_reader as (
  select i.reader_id, i.segment, max(i.cur_words) as words, sum(i.ms) as ms, sum(i.revisits) as revisits
  from inc i group by i.reader_id, i.segment having sum(i.ms) > 0),
 finished as (
  select distinct s.reader_id from public.reading_sessions s
  where s.share_id = get_beta_patterns.share_id and s.stop_segment is null),
 stops as (
  select i.reader_id, max(i.segment) as segment from inc i
  where i.old_segment = i.stop_segment and i.reader_id not in (select reader_id from finished)
  group by i.reader_id),
 per_paragraph as (
  select c.segment, count(r.reader_id) as reached,
   percentile_cont(0.5) within group (order by r.ms * p.pace / nullif(r.words, 0)) as linger,
   count(r.reader_id) filter (where r.revisits > 0)::numeric / nullif(count(r.reader_id), 0) as reread,
   (select count(*) from stops st where st.segment = c.segment)::numeric / nullif((select n from readers), 0) as stop
  from cur c left join per_reader r on r.segment = c.segment left join pace p on p.reader_id = r.reader_id
  group by c.segment),
 ranked as (
  select pp.*,
   case when pp.reached > 0 and pp.linger is not null
    then percent_rank() over (partition by (pp.reached > 0 and pp.linger is not null) order by pp.linger) end as linger_rank,
   max(pp.reread) over () as max_reread, max(pp.stop) over () as max_stop
  from per_paragraph pp),
 ctx as (
  select distinct i.sid, i.page, i.noise, i.motion from inc i),
 noise as (select ctx.noise as k, count(*) as c from ctx where ctx.noise is not null group by 1),
 motion as (select ctx.motion as k, count(*) as c from ctx where ctx.motion is not null group by 1)
 select jsonb_build_object(
  'belowThreshold', (select readers from filtered) < 10,
  'readers', (select n from readers),
  'segments', coalesce((select jsonb_agg(jsonb_build_object(
    'segment', r.segment,
    'linger', case when r.reached = 0 then null when r.linger_rank is null then 0 else least(4, floor(r.linger_rank * 5))::int end,
    'reread', case when r.reached = 0 then null when coalesce(r.reread, 0) = 0 then 0 else ceil(4 * r.reread / r.max_reread)::int end,
    'stop', case when r.reached = 0 then null when coalesce(r.stop, 0) = 0 then 0 else ceil(4 * r.stop / r.max_stop)::int end,
    'uncertain', r.reached < 3) order by r.segment)
   from ranked r where (select n from readers) > 0), '[]'::jsonb),
  'context', jsonb_build_object(
   'noise', (select jsonb_object_agg(k, round(c::numeric / (select sum(c) from noise), 2)) from noise),
   'motion', (select jsonb_object_agg(k, round(c::numeric / (select sum(c) from motion), 2)) from motion)),
  'filters', (select jsonb_agg(fv.v order by fv.o) from (
   select 'all' as v, 0 as o
   union all
   select v.v, v.o from (values ('quiet', 1), ('moderate', 2), ('loud', 3), ('still', 4), ('moving', 5)) v(v, o)
   where (select count(distinct pt.reader_id) from parts pt where pt.noise = v.v or pt.motion = v.v) >= 10) fv))
 into result;

 return result || jsonb_build_object(
  'filter', f,
  'body', text_body,
  'title', (select w.title from public.beta_shares b join public.works w on w.id = b.work_id where b.id = get_beta_patterns.share_id),
  'pageRanges', (select public.beta_page_list(b.page_ranges) from public.beta_shares b where b.id = get_beta_patterns.share_id),
  -- Only the author sees whom the patterns are shared with.
  'shares', case when owner then coalesce((
   select jsonb_agg(jsonb_build_object('publisherId', ps.publisher_id, 'name', p.name, 'sharedAt', ps.created_at) order by ps.created_at)
   from public.pattern_shares ps join public.publishers p on p.id = ps.publisher_id
   where ps.share_id = get_beta_patterns.share_id), '[]'::jsonb) end);
end $$;

-- The author shows (or stops showing) a share's patterns to an approved publication.
create function public.share_beta_patterns(share_id uuid, publisher_id uuid, shared boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
 if auth.uid() is null or shared is null
  or not public.beta_records_patterns(share_beta_patterns.share_id)
  or not exists (select 1 from public.beta_shares b join public.works w on w.id = b.work_id
   where b.id = share_beta_patterns.share_id and w.owner_id = auth.uid()) then
  raise exception 'not_allowed' using errcode = '42501';
 end if;
 if not shared then
  delete from public.pattern_shares s where s.share_id = share_beta_patterns.share_id and s.publisher_id = share_beta_patterns.publisher_id;
  return;
 end if;
 if not exists (select 1 from public.publishers p where p.id = share_beta_patterns.publisher_id and p.approval_status = 'approved')
  or public.is_blocked(auth.uid(), share_beta_patterns.publisher_id) then
  raise exception 'not_allowed' using errcode = '42501';
 end if;
 insert into public.pattern_shares (share_id, publisher_id) values (share_beta_patterns.share_id, share_beta_patterns.publisher_id)
 on conflict do nothing;
end $$;

-- What the beta reader's text tab needs in one call: whether the share has text (null = not extracted
-- yet; the app asks the gateway, which extracts it), whether this reading can be recorded, the reader's
-- own choices, whether the caller may open the patterns, and the text for those who may read the share.
create function public.beta_reading_context(share_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
 select jsonb_build_object(
  'hasText', (select t.body <> '' from public.beta_share_texts t where t.share_id = beta_reading_context.share_id),
  'recordable', public.is_beta_reader(beta_reading_context.share_id) and public.beta_records_patterns(beta_reading_context.share_id)
   and exists (select 1 from public.profiles p where p.id = auth.uid()),
  'consent', (select rc.level from public.reading_consents rc where rc.user_id = auth.uid()),
  'noiseAllowed', coalesce((select rc.noise_allowed from public.reading_consents rc where rc.user_id = auth.uid()), false),
  'cameraAllowed', (select rc.camera_allowed from public.reading_consents rc where rc.user_id = auth.uid()),
  'canSeePatterns', public.can_see_beta_patterns(beta_reading_context.share_id),
  'body', case when public.can_read_beta_share(beta_reading_context.share_id)
   then (select nullif(t.body, '') from public.beta_share_texts t where t.share_id = beta_reading_context.share_id) end)
$$;

-- S-58: the author's shares of a work that have at least one recorded reading.
create function public.beta_shares_with_readings(work_id uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
 select coalesce(array_agg(b.id order by b.id), '{}') from public.beta_shares b join public.works w on w.id = b.work_id
 where b.work_id = beta_shares_with_readings.work_id and w.owner_id = auth.uid()
 and exists (select 1 from public.reading_sessions s where s.share_id = b.id)
$$;

revoke execute on function public.save_beta_text(uuid, text), public.beta_records_patterns(uuid), public.is_beta_reader(uuid),
 public.record_reading_session(uuid, jsonb, integer, boolean), public.can_see_beta_patterns(uuid),
 public.get_beta_patterns(uuid, text), public.share_beta_patterns(uuid, uuid, boolean),
 public.beta_reading_context(uuid), public.beta_shares_with_readings(uuid) from public, anon, authenticated;
grant execute on function public.record_reading_session(uuid, jsonb, integer, boolean), public.can_see_beta_patterns(uuid),
 public.get_beta_patterns(uuid, text), public.share_beta_patterns(uuid, uuid, boolean),
 public.beta_reading_context(uuid), public.beta_shares_with_readings(uuid) to authenticated;
grant execute on function public.save_beta_text(uuid, text) to service_role;
