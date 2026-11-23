-- Task 03.5: opt-in reading patterns (heatmap). Database design §7, "Heatmap de citire".
-- Readers opt in; sessions are recorded only on public excerpts; nobody reads sessions directly,
-- only the aggregate function, which applies the 10-reader threshold and never returns reader IDs.
-- No audio is stored anywhere: noise is a coarse level computed on the phone. No retention period yet.

create type public.consent_level as enum ('off','standard','no_threshold');
create type public.motion_context as enum ('still','moving');
create type public.noise_level as enum ('quiet','moderate','loud');

create table public.reading_consents (
 user_id uuid primary key references public.profiles(id) on delete cascade,
 level public.consent_level not null default 'off',
 noise_allowed boolean not null default false,
 updated_at timestamptz not null default now(),
 check (level <> 'off' or not noise_allowed)
);

create table public.reading_sessions (
 id uuid primary key default gen_random_uuid(),
 reader_id uuid not null references public.profiles(id) on delete cascade,
 excerpt_id uuid not null references public.excerpts(content_id) on delete cascade,
 text_version_id uuid not null references public.text_versions(id) on delete cascade,
 consent_level public.consent_level not null check (consent_level in ('standard','no_threshold')),
 segments jsonb not null check (jsonb_typeof(segments) = 'array'),
 stop_segment integer check (stop_segment >= 0),
 motion public.motion_context,
 noise public.noise_level,
 created_at timestamptz not null default now()
);
create index reading_sessions_version_idx on public.reading_sessions(excerpt_id, text_version_id);

create table public.pattern_shares (
 excerpt_id uuid references public.excerpts(content_id) on delete cascade,
 publisher_id uuid references public.publishers(id) on delete cascade,
 created_at timestamptz not null default now(),
 primary key (excerpt_id, publisher_id)
);

alter table public.reading_consents enable row level security;
alter table public.reading_sessions enable row level security;
alter table public.pattern_shares enable row level security;
revoke all on public.reading_sessions from anon, authenticated;
revoke insert, update, delete on public.reading_consents, public.pattern_shares from anon, authenticated;
-- The reader sees only their own choice; sessions have no client policy at all.
create policy reading_consents_select on public.reading_consents for select to authenticated using (user_id = auth.uid());
create policy pattern_shares_select on public.pattern_shares for select to authenticated using (
 publisher_id = auth.uid()
 or exists (select 1 from public.contents c where c.id = excerpt_id and c.account_id = auth.uid()));

-- Segments are the paragraphs of the exact text version, in order: <p> and <h3> blocks of the HTML
-- (the app splits the same way, src/features/patterns/segments.ts), or blank-line paragraphs of older plain text.
create function public.text_segment_count(body text) returns integer
language sql immutable set search_path = '' as $$
 select case when body ~ '^\s*<' then regexp_count(body, '<(p|h3)(\s[^>]*)?>', 1, 'i')
 else (select count(*)::int from regexp_split_to_table(body, '\n{2,}')) end
$$;

-- An excerpt whose reading can be recorded: the author's own public excerpt, published and visible.
create function public.excerpt_records_patterns(excerpt_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
 select exists (
  select 1 from public.excerpts e join public.contents c on c.id = e.content_id
  where e.content_id = excerpt_records_patterns.excerpt_id and c.kind = 'excerpt'
  and c.deleted_at is null and c.hidden_at is null
  and e.share_kind = 'excerpt' and e.source = 'own_work' and e.audience = 'public'
  and e.published_version_id is not null)
$$;

create function public.set_reading_pattern_consent(level public.consent_level, noise boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
 if auth.uid() is null or set_reading_pattern_consent.level is null
  or not exists (select 1 from public.profiles p where p.id = auth.uid()) then
  raise exception 'not_allowed' using errcode = '42501';
 end if;
 insert into public.reading_consents (user_id, level, noise_allowed, updated_at)
 values (auth.uid(), set_reading_pattern_consent.level,
  set_reading_pattern_consent.level <> 'off' and coalesce(set_reading_pattern_consent.noise, false), now())
 on conflict (user_id) do update set level = excluded.level, noise_allowed = excluded.noise_allowed, updated_at = now();
end $$;

-- Returns false when nothing is stored (no consent, or the author reading their own excerpt).
-- context: {"motion": "still"|"moving"|null, "noise": "quiet"|"moderate"|"loud"|null}, reduced on the phone.
create function public.record_reading_session(excerpt_id uuid, text_version_id uuid, segments jsonb,
 stop_segment integer default null, context jsonb default '{}'::jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
 consent public.reading_consents;
 total integer;
 item jsonb;
 seen integer[] := '{}';
begin
 if auth.uid() is null then raise exception 'not_allowed' using errcode = '42501'; end if;
 if not public.excerpt_records_patterns(record_reading_session.excerpt_id)
  or not public.can_view_content(record_reading_session.excerpt_id)
  or not exists (select 1 from public.excerpts e where e.content_id = record_reading_session.excerpt_id
   and e.published_version_id = record_reading_session.text_version_id) then
  raise exception 'not_recordable' using errcode = '42501';
 end if;
 select * into consent from public.reading_consents rc where rc.user_id = auth.uid();
 if consent is null or consent.level = 'off' then return false; end if;
 if exists (select 1 from public.contents c where c.id = record_reading_session.excerpt_id and c.account_id = auth.uid()) then
  return false;
 end if;

 select public.text_segment_count(tv.body) into total from public.text_versions tv where tv.id = record_reading_session.text_version_id;
 if jsonb_typeof(record_reading_session.segments) is distinct from 'array'
  or jsonb_array_length(record_reading_session.segments) > total
  or (record_reading_session.stop_segment is not null and record_reading_session.stop_segment not between 0 and total - 1) then
  raise exception 'invalid_segments' using errcode = '22023';
 end if;
 for item in select value from jsonb_array_elements(record_reading_session.segments) loop
  if jsonb_typeof(item) <> 'object' or jsonb_typeof(item->'segment') is distinct from 'number'
   or jsonb_typeof(item->'ms') is distinct from 'number' or jsonb_typeof(item->'revisits') is distinct from 'number'
   or (item->>'segment') !~ '^\d+$' or (item->>'ms') !~ '^\d+$' or (item->>'revisits') !~ '^\d+$'
   or (item->>'segment')::int >= total or (item->>'segment')::int = any(seen) then
   raise exception 'invalid_segments' using errcode = '22023';
  end if;
  seen := seen || (item->>'segment')::int;
 end loop;
 if coalesce(record_reading_session.context->>'motion', 'still') not in ('still', 'moving')
  or coalesce(record_reading_session.context->>'noise', 'quiet') not in ('quiet', 'moderate', 'loud') then
  raise exception 'invalid_context' using errcode = '22023';
 end if;

 insert into public.reading_sessions (reader_id, excerpt_id, text_version_id, consent_level, segments, stop_segment, motion, noise)
 values (auth.uid(), record_reading_session.excerpt_id, record_reading_session.text_version_id, consent.level,
  (select coalesce(jsonb_agg(jsonb_build_object('segment', (x->>'segment')::int, 'ms', (x->>'ms')::bigint, 'revisits', (x->>'revisits')::int)), '[]'::jsonb)
   from jsonb_array_elements(record_reading_session.segments) x),
  record_reading_session.stop_segment,
  (record_reading_session.context->>'motion')::public.motion_context,
  -- The level enters only when the reader allowed the microphone.
  case when consent.noise_allowed then (record_reading_session.context->>'noise')::public.noise_level end);
 return true;
end $$;

-- The author, or a publication the author shared these patterns with.
create function public.can_see_excerpt_patterns(excerpt_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
 select auth.uid() is not null and public.excerpt_records_patterns(can_see_excerpt_patterns.excerpt_id) and (
  exists (select 1 from public.contents c where c.id = can_see_excerpt_patterns.excerpt_id and c.account_id = auth.uid())
  or exists (select 1 from public.pattern_shares s where s.excerpt_id = can_see_excerpt_patterns.excerpt_id and s.publisher_id = auth.uid()
   and not exists (select 1 from public.contents c where c.id = s.excerpt_id and public.is_blocked(auth.uid(), c.account_id))))
$$;

-- Aggregate only, for the current published text. From 10 consenting readers every session counts;
-- below that only readers who chose no_threshold count. Never reader IDs, names or per-reader rows.
-- shade 0–3 is the paragraph's share of reading time against the longest one; reread and stopped
-- are shares of included readers; context gives coarse proportions of sessions.
create function public.get_excerpt_patterns(excerpt_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
 version_id uuid;
 owner boolean;
 result jsonb;
begin
 if not public.can_see_excerpt_patterns(get_excerpt_patterns.excerpt_id) then
  raise exception 'not_allowed' using errcode = '42501';
 end if;
 select e.published_version_id into version_id from public.excerpts e where e.content_id = get_excerpt_patterns.excerpt_id;
 owner := exists (select 1 from public.contents c where c.id = get_excerpt_patterns.excerpt_id and c.account_id = auth.uid());

 with base as (
  select s.reader_id, s.consent_level, s.segments, s.stop_segment, s.motion, s.noise from public.reading_sessions s
  where s.excerpt_id = get_excerpt_patterns.excerpt_id and s.text_version_id = version_id),
 total as (select count(distinct reader_id) as readers from base),
 inc as (select b.* from base b cross join total t where t.readers >= 10 or b.consent_level = 'no_threshold'),
 n as (select count(distinct reader_id) as readers from inc),
 per_segment as (
  select (x->>'segment')::int as segment, sum((x->>'ms')::bigint) as ms,
   count(distinct i.reader_id) filter (where (x->>'revisits')::int > 0) as rereaders
  from inc i cross join lateral jsonb_array_elements(i.segments) x group by 1),
 stops as (select stop_segment as segment, count(distinct reader_id) as stoppers from inc where stop_segment is not null group by 1),
 segs as (
  select coalesce(p.segment, st.segment) as segment, coalesce(p.ms, 0) as ms,
   coalesce(p.rereaders, 0) as rereaders, coalesce(st.stoppers, 0) as stoppers
  from per_segment p full join stops st on st.segment = p.segment),
 motion as (select motion::text as k, count(*) as c from inc where motion is not null group by 1),
 noise as (select noise::text as k, count(*) as c from inc where noise is not null group by 1)
 select jsonb_build_object(
  'belowThreshold', (select readers from total) < 10,
  'readers', (select readers from n),
  'segments', coalesce((
   select jsonb_agg(jsonb_build_object(
    'segment', s.segment,
    'shade', case when m.max_ms > 0 then ceil(3.0 * s.ms / m.max_ms)::int else 0 end,
    'reread', round(s.rereaders::numeric / (select readers from n), 2),
    'stopped', round(s.stoppers::numeric / (select readers from n), 2)) order by s.segment)
   from segs s cross join (select max(ms) as max_ms from segs) m), '[]'::jsonb),
  'context', jsonb_build_object(
   'motion', (select jsonb_object_agg(k, round(c::numeric / (select sum(c) from motion), 2)) from motion),
   'noise', (select jsonb_object_agg(k, round(c::numeric / (select sum(c) from noise), 2)) from noise)))
 into result;

 return result || jsonb_build_object(
  'textVersionId', version_id,
  'body', (select tv.body from public.text_versions tv where tv.id = version_id),
  -- Only the author sees whom the patterns are shared with.
  'shares', case when owner then coalesce((
   select jsonb_agg(jsonb_build_object('publisherId', ps.publisher_id, 'name', p.name, 'sharedAt', ps.created_at) order by ps.created_at)
   from public.pattern_shares ps join public.publishers p on p.id = ps.publisher_id
   where ps.excerpt_id = get_excerpt_patterns.excerpt_id), '[]'::jsonb) end);
end $$;

-- The author shows (or stops showing) an excerpt's patterns to an approved publication.
create function public.share_excerpt_patterns(excerpt_id uuid, publisher_id uuid, shared boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
 if auth.uid() is null or shared is null
  or not public.excerpt_records_patterns(share_excerpt_patterns.excerpt_id)
  or not exists (select 1 from public.contents c where c.id = share_excerpt_patterns.excerpt_id and c.account_id = auth.uid()) then
  raise exception 'not_allowed' using errcode = '42501';
 end if;
 if not shared then
  delete from public.pattern_shares s where s.excerpt_id = share_excerpt_patterns.excerpt_id and s.publisher_id = share_excerpt_patterns.publisher_id;
  return;
 end if;
 if not exists (select 1 from public.publishers p where p.id = share_excerpt_patterns.publisher_id and p.approval_status = 'approved')
  or public.is_blocked(auth.uid(), share_excerpt_patterns.publisher_id) then
  raise exception 'not_allowed' using errcode = '42501';
 end if;
 insert into public.pattern_shares (excerpt_id, publisher_id) values (share_excerpt_patterns.excerpt_id, share_excerpt_patterns.publisher_id)
 on conflict do nothing;
end $$;

-- What the excerpt page needs in one call: whether this reading can be recorded, the reader's own
-- choice (null = never asked), whether the caller may open the patterns, and the exact published text.
create function public.reading_patterns_context(excerpt_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
 select jsonb_build_object(
  'recordable', visible and public.excerpt_records_patterns(reading_patterns_context.excerpt_id)
   and not exists (select 1 from public.contents c where c.id = reading_patterns_context.excerpt_id and c.account_id = auth.uid())
   and exists (select 1 from public.profiles p where p.id = auth.uid()),
  'consent', (select rc.level from public.reading_consents rc where rc.user_id = auth.uid()),
  'noiseAllowed', coalesce((select rc.noise_allowed from public.reading_consents rc where rc.user_id = auth.uid()), false),
  'canSeePatterns', public.can_see_excerpt_patterns(reading_patterns_context.excerpt_id),
  'textVersionId', case when visible then (select e.published_version_id from public.excerpts e where e.content_id = reading_patterns_context.excerpt_id) end,
  'body', case when visible then (select tv.body from public.excerpts e join public.text_versions tv on tv.id = e.published_version_id
   where e.content_id = reading_patterns_context.excerpt_id) end)
 from (select auth.uid() is not null and public.can_view_content(reading_patterns_context.excerpt_id) as visible) v
$$;

revoke execute on function public.text_segment_count(text), public.excerpt_records_patterns(uuid),
 public.set_reading_pattern_consent(public.consent_level, boolean),
 public.record_reading_session(uuid, uuid, jsonb, integer, jsonb), public.can_see_excerpt_patterns(uuid),
 public.get_excerpt_patterns(uuid), public.share_excerpt_patterns(uuid, uuid, boolean), public.reading_patterns_context(uuid) from public, anon;
grant execute on function public.text_segment_count(text), public.set_reading_pattern_consent(public.consent_level, boolean),
 public.record_reading_session(uuid, uuid, jsonb, integer, jsonb), public.can_see_excerpt_patterns(uuid),
 public.get_excerpt_patterns(uuid), public.share_excerpt_patterns(uuid, uuid, boolean), public.reading_patterns_context(uuid) to authenticated;
