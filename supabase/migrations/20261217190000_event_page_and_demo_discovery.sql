-- Event page and demo discovery (2026-12-17).
--
-- 1. An event asks "Will you come?" with three answers: yes, maybe (interested) and no. The third is new: not_going.
-- 2. The external registration link is gone from events: people answer on the page, they do not register elsewhere.
-- 3. discoveries.unlock_anywhere marks a demo discovery that opens from anywhere, so the reveal can be shown
--    without standing at the place. Only seed data sets it; save_discovery never does and clients cannot write the table.
alter type public.event_intent add value if not exists 'not_going';

alter table public.discoveries add column unlock_anywhere boolean not null default false;

CREATE OR REPLACE FUNCTION public.event_detail(id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'id', e.id, 'title', e.title, 'description', e.description, 'startsAt', e.starts_at, 'endsAt', e.ends_at,
    'timezone', e.timezone, 'venue', e.venue,
    'lat', extensions.st_y(e.location::extensions.geometry), 'lng', extensions.st_x(e.location::extensions.geometry),
    'coverPath', e.cover_path, 'cancelled', e.cancelled_at is not null, 'isCreator', e.creator_id = auth.uid(),
    'creator', jsonb_build_object('id', e.creator_id, 'name', public.account_name(e.creator_id)),
    'participants', coalesce((select jsonb_agg(jsonb_build_object('id', p.account_id, 'name', public.account_name(p.account_id), 'status', p.status)
        order by p.account_id = e.creator_id desc, public.account_name(p.account_id))
      from public.event_participants p
      where p.event_id = e.id and not public.is_blocked(auth.uid(), p.account_id)
        and (p.status = 'confirmed' or e.creator_id = auth.uid() or p.account_id = auth.uid())), '[]'::jsonb),
    'works', coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'title', w.title, 'coverPath', w.cover_path, 'coverTitleColor', w.cover_title_color) order by w.title)
      from public.event_works ew join public.works w on w.id = ew.work_id
      where ew.event_id = e.id and w.visibility = 'public'), '[]'::jsonb),
    'myIntent', (select i.intent from public.event_intents i where i.event_id = e.id and i.user_id = auth.uid()),
    'myInvitation', (select p.status from public.event_participants p
      where p.event_id = e.id and p.account_id = auth.uid() and p.account_id <> e.creator_id))
  from public.events e
  where e.id = event_detail.id and auth.uid() is not null and e.hidden_at is null
    and not public.is_blocked(auth.uid(), e.creator_id);
$function$;

CREATE OR REPLACE FUNCTION public.write_event(event_id uuid, input jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  actor uuid := auth.uid();
  starts timestamptz;
  ends timestamptz;
  lat double precision := (input->>'lat')::double precision;
  lng double precision := (input->>'lng')::double precision;
  zone text := input->>'timezone';
  cover text := nullif(btrim(input->>'coverPath'), '');
  participants uuid[] := coalesce((select array_agg(distinct x::uuid) from jsonb_array_elements_text(coalesce(input->'participantIds', '[]')) x), '{}');
  works uuid[] := coalesce((select array_agg(distinct x::uuid) from jsonb_array_elements_text(coalesce(input->'workIds', '[]')) x), '{}');
  added uuid;
begin
  begin
    starts := (input->>'startsAt')::timestamptz;
    ends := (input->>'endsAt')::timestamptz;
  exception when others then
    raise exception 'invalid time' using errcode = '22023';
  end;
  if coalesce(btrim(input->>'title'), '') = '' or char_length(input->>'title') > 200
     or char_length(input->>'description') > 5000 or char_length(input->>'venue') > 300
     or starts is null or (ends is not null and ends <= starts)
     or lat is null or lng is null or lat not between -90 and 90 or lng not between -180 and 180
     or zone is null or not exists (select 1 from pg_catalog.pg_timezone_names t where t.name = zone)
     or (cover is not null and cover not like actor::text || '/%') then
    raise exception 'invalid event' using errcode = '22023';
  end if;

  update public.events e set
    title = btrim(input->>'title'),
    description = nullif(btrim(input->>'description'), ''),
    starts_at = starts, ends_at = ends, timezone = zone,
    venue = nullif(btrim(input->>'venue'), ''),
    location = extensions.st_setsrid(extensions.st_makepoint(lng, lat), 4326)::extensions.geography,
    cover_path = cover, updated_at = now()
  where e.id = write_event.event_id;

  -- Only public books, so a private title never shows through an event.
  delete from public.event_works w where w.event_id = write_event.event_id;
  insert into public.event_works (event_id, work_id)
    select write_event.event_id, w.id from public.works w where w.id = any (works) and w.visibility = 'public';

  -- Removed participants go; kept ones keep their answer; new ones wait for their own confirmation.
  delete from public.event_participants p
    where p.event_id = write_event.event_id and p.account_id <> actor and not (p.account_id = any (participants));
  for added in
    insert into public.event_participants (event_id, account_id, status)
      select write_event.event_id, a.id, 'pending' from public.accounts a
      where a.id = any (participants) and a.id <> actor and not public.is_blocked(actor, a.id)
        and (exists (select 1 from public.publishers p where p.id = a.id)
             or exists (select 1 from public.profiles p where p.id = a.id and p.author_enabled))
    on conflict do nothing
    returning account_id
  loop
    perform public.enqueue_event('event_invited', write_event.event_id,
      'event_invited:' || write_event.event_id || ':' || added, array[added], '{in_app}');
  end loop;
end $function$;

CREATE OR REPLACE FUNCTION public.discovery_preview(id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'id', d.id, 'title', d.title, 'hint', d.hint,
    'lat', extensions.st_y(d.location::extensions.geometry), 'lng', extensions.st_x(d.location::extensions.geometry),
    'creator', jsonb_build_object('id', d.creator_id, 'name', public.account_name(d.creator_id)),
    'workId', d.work_id, 'stopped', d.stopped_at is not null, 'removed', d.removed_at is not null,
    'isCreator', d.creator_id = auth.uid(), 'unlockAnywhere', d.unlock_anywhere,
    'unlocked', exists (select 1 from public.discovery_unlocks u where u.discovery_id = d.id and u.user_id = auth.uid()))
  from public.discoveries d
  where d.id = discovery_preview.id and auth.uid() is not null and d.hidden_at is null
    and not public.is_blocked(auth.uid(), d.creator_id)
    and (d.removed_at is null or d.creator_id = auth.uid()
      or exists (select 1 from public.discovery_unlocks u where u.discovery_id = d.id and u.user_id = auth.uid()));
$function$;

CREATE OR REPLACE FUNCTION public.unlock_discovery(discovery_id uuid, lat double precision, lng double precision, accuracy_m double precision, captured_at timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  d public.discoveries;
  got uuid;
begin
  -- Only people unlock; publication accounts have no profile.
  if auth.uid() is null or not exists (select 1 from public.profiles p where p.id = auth.uid()) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select * into d from public.discoveries x where x.id = unlock_discovery.discovery_id and x.hidden_at is null;
  if d.id is null or public.is_blocked(auth.uid(), d.creator_id) then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  if d.removed_at is not null then
    raise exception 'removed' using errcode = '22023';
  end if;
  select u.variant_version_id into got from public.discovery_unlocks u where u.discovery_id = d.id and u.user_id = auth.uid();
  if got is not null then
    return jsonb_build_object('variantVersionId', got);
  end if;
  if d.stopped_at is not null then
    raise exception 'stopped' using errcode = '22023';
  end if;
  -- A demo discovery opens from anywhere, so it can be shown without standing at the place.
  if not d.unlock_anywhere then
    if accuracy_m is null or accuracy_m > 50 then
      raise exception 'inaccurate' using errcode = '22023';
    end if;
    if captured_at is null or captured_at < now() - interval '30 seconds' or captured_at > now() + interval '30 seconds' then
      raise exception 'stale' using errcode = '22023';
    end if;
    -- not proof against spoofing: the client reports the position
    if lat is null or lng is null or lat not between -90 and 90 or lng not between -180 and 180
       or not extensions.st_dwithin(d.location, extensions.st_setsrid(extensions.st_makepoint(lng, lat), 4326)::extensions.geography, 100) then
      raise exception 'too_far' using errcode = '22023';
    end if;
  end if;
  -- Two taps at once insert one row; both calls then read the same stored variant.
  insert into public.discovery_unlocks (discovery_id, user_id, variant_version_id)
    select d.id, auth.uid(), dv.current_version_id from public.discovery_variants dv
    where dv.discovery_id = d.id and dv.active and dv.current_version_id is not null
    order by random() limit 1
    on conflict on constraint discovery_unlocks_pkey do nothing;
  select u.variant_version_id into got from public.discovery_unlocks u where u.discovery_id = d.id and u.user_id = auth.uid();
  if got is null then
    raise exception 'no_variant' using errcode = '22023';
  end if;
  return jsonb_build_object('variantVersionId', got);
end $function$;

CREATE OR REPLACE FUNCTION public.update_event(id uuid, input jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  e public.events;
  before text;
  after text;
  recipients uuid[];
begin
  select * into e from public.events x where x.id = update_event.id for update;
  if e.id is null or e.creator_id <> auth.uid() or e.hidden_at is not null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if e.cancelled_at is not null then raise exception 'cancelled' using errcode = '22023'; end if;
  before := concat_ws('|', e.title, e.description, e.starts_at, e.ends_at, e.timezone, e.venue, e.location::text);
  perform public.write_event(e.id, input);
  select concat_ws('|', x.title, x.description, x.starts_at, x.ends_at, x.timezone, x.venue, x.location::text)
    into after from public.events x where x.id = e.id;
  if after is distinct from before then
    select array_agg(i.user_id) into recipients from public.event_intents i where i.event_id = e.id;
    if recipients is not null then
      perform public.enqueue_event('event_changed', e.id, 'event_changed:' || e.id || ':' || md5(after), recipients, '{in_app}');
    end if;
  end if;
end $function$;

alter table public.events drop column registration_url;
