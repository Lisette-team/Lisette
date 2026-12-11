-- 05.1 follow-up (2026-12-10): an event has an optional cover photo, in its creator's own public-media folder.
alter table public.events add column cover_path text check (cover_path like (creator_id::text || '/%'));

create or replace function public.write_event(event_id uuid, input jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  starts timestamptz;
  ends timestamptz;
  lat double precision := (input->>'lat')::double precision;
  lng double precision := (input->>'lng')::double precision;
  zone text := input->>'timezone';
  link text := nullif(btrim(input->>'registrationUrl'), '');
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
     or (link is not null and link !~ '^https://')
     or (cover is not null and cover not like actor::text || '/%') then
    raise exception 'invalid event' using errcode = '22023';
  end if;

  update public.events e set
    title = btrim(input->>'title'),
    description = nullif(btrim(input->>'description'), ''),
    starts_at = starts, ends_at = ends, timezone = zone,
    venue = nullif(btrim(input->>'venue'), ''),
    location = extensions.st_setsrid(extensions.st_makepoint(lng, lat), 4326)::extensions.geography,
    registration_url = link, cover_path = cover, updated_at = now()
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
end $$;
revoke execute on function public.write_event(uuid, jsonb) from public, anon, authenticated;

create or replace function public.event_detail(id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', e.id, 'title', e.title, 'description', e.description, 'startsAt', e.starts_at, 'endsAt', e.ends_at,
    'timezone', e.timezone, 'venue', e.venue,
    'lat', extensions.st_y(e.location::extensions.geometry), 'lng', extensions.st_x(e.location::extensions.geometry),
    'registrationUrl', e.registration_url, 'coverPath', e.cover_path, 'cancelled', e.cancelled_at is not null, 'isCreator', e.creator_id = auth.uid(),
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
$$;

