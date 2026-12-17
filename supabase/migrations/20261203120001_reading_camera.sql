-- Front camera gaze (design of 2026-12-03, "Consent and data"). The camera is a separate, optional
-- consent on top of the reading-pattern consent: camera_allowed is null when never asked, false when
-- declined, true when agreed, and never true while the level is off. Sessions only record whether the
-- camera was used; no image or gaze point is stored by the database.

alter table public.reading_consents add column if not exists camera_allowed boolean;
alter table public.reading_consents drop constraint if exists reading_consents_camera_check;
alter table public.reading_consents add constraint reading_consents_camera_check check (level <> 'off' or camera_allowed is not true);
alter table public.reading_sessions add column if not exists used_camera boolean not null default false;

-- Needs the caller's consent row; allowing also needs a level other than off.
create or replace function public.set_reading_camera_consent(allowed boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
 if auth.uid() is null or set_reading_camera_consent.allowed is null
  or not exists (select 1 from public.reading_consents rc where rc.user_id = auth.uid()
   and (not set_reading_camera_consent.allowed or rc.level <> 'off')) then
  raise exception 'not_allowed' using errcode = '42501';
 end if;
 update public.reading_consents rc set camera_allowed = set_reading_camera_consent.allowed, updated_at = now()
 where rc.user_id = auth.uid();
end $$;

-- Turning consent off also turns the camera off (a never-asked camera stays null).
create or replace function public.set_reading_pattern_consent(level public.consent_level, noise boolean, delete_history boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
begin
 if auth.uid() is null or set_reading_pattern_consent.level is null
  or not exists (select 1 from public.profiles p where p.id = auth.uid()) then
  raise exception 'not_allowed' using errcode = '42501';
 end if;
 insert into public.reading_consents (user_id, level, noise_allowed, updated_at)
 values (auth.uid(), set_reading_pattern_consent.level,
  set_reading_pattern_consent.level <> 'off' and coalesce(set_reading_pattern_consent.noise, false), now())
 on conflict (user_id) do update set level = excluded.level, noise_allowed = excluded.noise_allowed,
  camera_allowed = case when excluded.level = 'off' and reading_consents.camera_allowed is true then false else reading_consents.camera_allowed end,
  updated_at = now();
 if coalesce(set_reading_pattern_consent.delete_history, false) then
  delete from public.reading_sessions s where s.reader_id = auth.uid();
 end if;
end $$;

-- Same as before, with used_camera: stored only when the reader's camera consent is true.
drop function if exists public.record_reading_session(uuid, uuid, jsonb, integer);
drop function if exists public.record_reading_session(uuid, uuid, jsonb, integer, boolean);
create function public.record_reading_session(excerpt_id uuid, text_version_id uuid, pages jsonb,
 stop_segment integer default null, used_camera boolean default false) returns boolean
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

 insert into public.reading_sessions (reader_id, excerpt_id, text_version_id, consent_level, pages, stop_segment, used_camera)
 values (auth.uid(), record_reading_session.excerpt_id, record_reading_session.text_version_id, consent.level,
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

-- Adds cameraAllowed (null when the reader has no consent row, or was never asked about the camera).
create or replace function public.reading_patterns_context(excerpt_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
 select jsonb_build_object(
  'recordable', visible and public.excerpt_records_patterns(reading_patterns_context.excerpt_id)
   and not exists (select 1 from public.contents c where c.id = reading_patterns_context.excerpt_id and c.account_id = auth.uid())
   and exists (select 1 from public.profiles p where p.id = auth.uid()),
  'consent', (select rc.level from public.reading_consents rc where rc.user_id = auth.uid()),
  'noiseAllowed', coalesce((select rc.noise_allowed from public.reading_consents rc where rc.user_id = auth.uid()), false),
  'cameraAllowed', (select rc.camera_allowed from public.reading_consents rc where rc.user_id = auth.uid()),
  'canSeePatterns', public.can_see_excerpt_patterns(reading_patterns_context.excerpt_id),
  'textVersionId', case when visible then (select e.published_version_id from public.excerpts e where e.content_id = reading_patterns_context.excerpt_id) end,
  'body', case when visible then (select tv.body from public.excerpts e join public.text_versions tv on tv.id = e.published_version_id
   where e.content_id = reading_patterns_context.excerpt_id) end)
 from (select auth.uid() is not null and public.can_view_content(reading_patterns_context.excerpt_id) as visible) v
$$;

revoke execute on function public.set_reading_camera_consent(boolean),
 public.record_reading_session(uuid, uuid, jsonb, integer, boolean) from public, anon, authenticated;
grant execute on function public.set_reading_camera_consent(boolean),
 public.record_reading_session(uuid, uuid, jsonb, integer, boolean) to authenticated;
