-- Task 03.5: opt-in reading patterns (heatmap). Database design §7, "Heatmap de citire"; requirements
-- "Confirmed Reading Patterns for Authors (heatmap)" (design of 2026-11-23).
-- Readers opt in; sessions are recorded only on the author's public excerpts, from the Android app; nobody
-- reads sessions directly, only the aggregate function, which applies the 10-reader threshold and never
-- returns reader IDs. No audio is stored anywhere: noise is a coarse level computed on the phone.
-- Sessions are kept 12 months (purge_old_reading_sessions, scheduled daily with pg_cron).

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

-- pages: one item per page of the paged reader the reader spent time on:
--   [{page, noise, motion, segments: [{segment, ms, words, revisits, hash}]}]
--   page     the page number in that reader's layout (screen and font decide it; only used to group parts)
--   noise    the page's dominant level: quiet | moderate | loud | null (null when the reader did not allow the
--            microphone, it was refused, or nothing was heard)
--   motion   the page's dominant state: still | moving | null
--   segments the paragraph parts shown on the page; segment = paragraph index of the text version (a
--            paragraph split over two pages has one part on each); ms = active time credited to the part;
--            words = words of the part; revisits = rereads of the part; hash = SHA-256 of the paragraph's
--            normalised text, the same on phone and server (src/features/patterns/hash.ts), so edits keep
--            the data of unchanged paragraphs.
-- Noise and motion live per page, not per session: there are no session-level context columns.
create table public.reading_sessions (
 id uuid primary key default gen_random_uuid(),
 reader_id uuid not null references public.profiles(id) on delete cascade,
 excerpt_id uuid not null references public.excerpts(content_id) on delete cascade,
 text_version_id uuid not null references public.text_versions(id) on delete cascade,
 consent_level public.consent_level not null check (consent_level in ('standard','no_threshold')),
 pages jsonb not null check (jsonb_typeof(pages) = 'array'),
 -- Last paragraph reached; null when the reader reached the last page. Refers to this version's indexes.
 stop_segment integer check (stop_segment >= 0),
 created_at timestamptz not null default now()
);
create index reading_sessions_excerpt_idx on public.reading_sessions(excerpt_id);
create index reading_sessions_reader_idx on public.reading_sessions(reader_id);
create index reading_sessions_created_idx on public.reading_sessions(created_at);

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

-- The paragraphs of a text version, in order: <p> and <h3> blocks of the HTML (the app splits the same
-- way, src/features/patterns/segments.ts), or blank-line paragraphs of older plain text. hash is the
-- SHA-256 of the paragraph's normalised text (no tags, <br> as a space, entities decoded, single spaces); words its word count.
create function public.text_paragraphs(body text) returns table(segment integer, hash text, words integer)
language sql immutable set search_path = '' as $$
 with raw as (
  select (t.ord - 1)::int as segment, t.chunk as content
  from regexp_split_to_table(body, '\n{2,}') with ordinality t(chunk, ord)
  where body !~ '^\s*<'
  union all
  select (row_number() over (order by t.ord) - 1)::int, regexp_replace(t.chunk, '^.*<(p|h3)(\s[^>]*)?>', '', 'i')
  from regexp_split_to_table(body, '</(p|h3)>', 'i') with ordinality t(chunk, ord)
  where body ~ '^\s*<' and t.chunk ~* '<(p|h3)(\s[^>]*)?>'
 ), norm as (
  select raw.segment, btrim(regexp_replace(
   replace(replace(replace(replace(replace(replace(regexp_replace(regexp_replace(raw.content, '<br\s*/?>', ' ', 'gi'), '<[^>]*>', '', 'g'),
    '&nbsp;', ' '), '&lt;', '<'), '&gt;', '>'), '&quot;', '"'), '&#39;', ''''), '&amp;', '&'),
   '\s+', ' ', 'g')) as plain
  from raw)
 select norm.segment, encode(sha256(convert_to(norm.plain, 'UTF8')), 'hex'),
  case when norm.plain = '' then 0 else array_length(regexp_split_to_array(norm.plain, ' '), 1) end
 from norm order by norm.segment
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

-- delete_history: also delete the reader's earlier sessions (offered when turning consent off).
create function public.set_reading_pattern_consent(level public.consent_level, noise boolean, delete_history boolean default false) returns void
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
 if coalesce(set_reading_pattern_consent.delete_history, false) then
  delete from public.reading_sessions s where s.reader_id = auth.uid();
 end if;
end $$;

-- Returns false when nothing is stored: no consent, the author reading their own excerpt, or under five
-- seconds of active reading. pages is validated whole, or the call fails with invalid_pages:
--   an array of at most 2000 objects {page, noise, motion, segments}; page a distinct integer >= 0;
--   noise null or quiet|moderate|loud; motion null or still|moving; segments a non-empty array of objects
--   {segment, ms, words, revisits, hash}: segment an index of this text version (distinct within the page),
--   ms, words and revisits integers >= 0 (ms at most one hour for a part), hash equal to the server's hash
--   of that paragraph (public.text_paragraphs). stop_segment is null or an index of the text version.
-- The server stores pages as received (noise only when the reader allowed the microphone).
create function public.record_reading_session(excerpt_id uuid, text_version_id uuid, pages jsonb,
 stop_segment integer default null) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
 consent public.reading_consents;
 total integer;
 page jsonb;
 item jsonb;
 seen_pages integer[] := '{}';
 seen_segments integer[];
 total_ms bigint := 0;
 expected text;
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

 select count(*) into total from public.text_versions tv, public.text_paragraphs(tv.body) p where tv.id = record_reading_session.text_version_id;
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
   select p.hash into expected from public.text_versions tv, public.text_paragraphs(tv.body) p
   where tv.id = record_reading_session.text_version_id and p.segment = (item->>'segment')::int;
   if item->>'hash' is distinct from expected then raise exception 'invalid_pages' using errcode = '22023'; end if;
   seen_segments := seen_segments || (item->>'segment')::int;
   total_ms := total_ms + (item->>'ms')::bigint;
  end loop;
 end loop;
 -- Sessions under five seconds of active reading are ignored.
 if total_ms < 5000 then return false; end if;

 insert into public.reading_sessions (reader_id, excerpt_id, text_version_id, consent_level, pages, stop_segment)
 values (auth.uid(), record_reading_session.excerpt_id, record_reading_session.text_version_id, consent.level,
  (select coalesce(jsonb_agg(jsonb_build_object('page', (x->>'page')::int,
    -- The level enters only when the reader allowed the microphone.
    'noise', case when consent.noise_allowed then x->>'noise' end, 'motion', x->>'motion',
    'segments', x->'segments') order by (x->>'page')::int), '[]'::jsonb)
   from jsonb_array_elements(record_reading_session.pages) x),
  record_reading_session.stop_segment);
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

-- The aggregate for the current published text. Never reader IDs, names, per-reader rows or raw numbers.
-- 1. Paragraph parts are matched to the current text by hash, so unchanged paragraphs keep the sessions
--    of older versions; changed paragraphs start again.
-- 2. context_filter (all, quiet, moderate, loud, still, moving) keeps the parts shown on a page with that
--    context. Threshold: with 10 or more readers (in the filtered set) every consenting reader counts;
--    below that only no-threshold readers count, and only without a filter. A filter with fewer than 10
--    readers returns belowThreshold and no patterns.
-- 3. Each reader counts once per excerpt: their sessions are merged (time and rereads add up).
--    Pace = the reader's median words per millisecond over the pages they read (page entries of at least
--    one second), over all their sessions of the excerpt, whatever the filter.
-- 4. Per paragraph, across readers:
--    linger  = median of ms / (words / pace), the time against what that reader's own pace would take;
--    reread  = readers with a revisit / readers who saw the paragraph;
--    stop    = readers whose last paragraph (never reaching the end, in any session) was this one / readers;
--    reach   = readers who saw the paragraph / readers (a paragraph seen by fewer than 3 readers is uncertain).
-- 5. Each layer becomes a step 0-4 relative to the same excerpt only: linger by quantile (percent rank of
--    the paragraph's linger among the excerpt's paragraphs); reread and stop 0 for none, else 1-4 by
--    their share of the excerpt's highest value. Paragraphs nobody saw have null steps. No raw numbers.
-- 6. Context proportions count each page read once (weighted by page), over the readers and filter used.
-- Provisional bands: docs/technical/reading-context.md.
create function public.get_excerpt_patterns(excerpt_id uuid, context_filter text default 'all') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
 version_id uuid;
 owner boolean;
 f text := coalesce(get_excerpt_patterns.context_filter, 'all');
 result jsonb;
begin
 if not public.can_see_excerpt_patterns(get_excerpt_patterns.excerpt_id) then
  raise exception 'not_allowed' using errcode = '42501';
 end if;
 if f not in ('all', 'quiet', 'moderate', 'loud', 'still', 'moving') then
  raise exception 'invalid_filter' using errcode = '22023';
 end if;
 select e.published_version_id into version_id from public.excerpts e where e.content_id = get_excerpt_patterns.excerpt_id;
 owner := exists (select 1 from public.contents c where c.id = get_excerpt_patterns.excerpt_id and c.account_id = auth.uid());

 with cur as (
  select p.segment, p.hash, p.words from public.text_versions tv cross join lateral public.text_paragraphs(tv.body) p where tv.id = version_id),
 parts as (
  select s.id as sid, s.reader_id, s.consent_level, s.stop_segment, (pg->>'page')::int as page,
   pg->>'noise' as noise, pg->>'motion' as motion, (x->>'segment')::int as old_segment, x->>'hash' as hash,
   (x->>'ms')::numeric as ms, (x->>'words')::numeric as words, (x->>'revisits')::int as revisits
  from public.reading_sessions s
  cross join lateral jsonb_array_elements(s.pages) pg
  cross join lateral jsonb_array_elements(pg->'segments') x
  where s.excerpt_id = get_excerpt_patterns.excerpt_id),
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
 -- Pace per page entry, then the median per reader.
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
  where s.excerpt_id = get_excerpt_patterns.excerpt_id and s.stop_segment is null),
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
  -- Context filters the author may choose: those with at least 10 readers.
  'filters', (select jsonb_agg(fv.v order by fv.o) from (
   select 'all' as v, 0 as o
   union all
   select v.v, v.o from (values ('quiet', 1), ('moderate', 2), ('loud', 3), ('still', 4), ('moving', 5)) v(v, o)
   where (select count(distinct pt.reader_id) from parts pt where pt.noise = v.v or pt.motion = v.v) >= 10) fv))
 into result;

 return result || jsonb_build_object(
  'filter', f,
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

-- Retention (confirmed 2026-11-23): sessions are kept 12 months. Returns how many were deleted.
create function public.purge_old_reading_sessions() returns integer
language plpgsql security definer set search_path = '' as $$
declare deleted integer;
begin
 delete from public.reading_sessions s where s.created_at < now() - interval '12 months';
 get diagnostics deleted = row_count;
 return deleted;
end $$;

revoke execute on function public.text_paragraphs(text), public.excerpt_records_patterns(uuid),
 public.set_reading_pattern_consent(public.consent_level, boolean, boolean),
 public.record_reading_session(uuid, uuid, jsonb, integer), public.can_see_excerpt_patterns(uuid),
 public.get_excerpt_patterns(uuid, text), public.share_excerpt_patterns(uuid, uuid, boolean),
 public.reading_patterns_context(uuid), public.purge_old_reading_sessions() from public, anon, authenticated;
grant execute on function public.set_reading_pattern_consent(public.consent_level, boolean, boolean),
 public.record_reading_session(uuid, uuid, jsonb, integer), public.can_see_excerpt_patterns(uuid),
 public.get_excerpt_patterns(uuid, text), public.share_excerpt_patterns(uuid, uuid, boolean),
 public.reading_patterns_context(uuid) to authenticated;

-- Daily purge where pg_cron exists (the local stack and Supabase have it); elsewhere schedule it by hand.
do $$
begin
 if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
  create extension if not exists pg_cron;
  perform cron.schedule('purge-reading-sessions', '17 3 * * *', 'select public.purge_old_reading_sessions()');
 end if;
end $$;
