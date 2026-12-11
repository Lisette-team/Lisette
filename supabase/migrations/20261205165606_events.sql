-- 05.1: literary events on the map. Tables from database design §8 ("Hartă" card); every write goes through
-- the functions below, which read the caller from auth.uid().
create extension if not exists postgis with schema extensions;

create type public.event_intent as enum ('interested', 'going');

create table public.events (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.accounts (id) on delete cascade,
  title text not null check (btrim(title) <> '' and char_length(title) <= 200),
  description text check (char_length(description) <= 5000),
  starts_at timestamptz not null,
  ends_at timestamptz check (ends_at > starts_at),
  timezone text not null,
  venue text check (char_length(venue) <= 300),
  location extensions.geography(Point, 4326) not null,
  registration_url text check (registration_url ~ '^https://'),
  cancelled_at timestamptz,
  hidden_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index events_location on public.events using gist (location);
create index events_creator on public.events (creator_id);

create table public.event_participants (
  event_id uuid references public.events (id) on delete cascade,
  account_id uuid references public.accounts (id) on delete cascade,
  status public.link_status not null default 'pending',
  primary key (event_id, account_id)
);
create index event_participants_account on public.event_participants (account_id);

create table public.event_works (
  event_id uuid references public.events (id) on delete cascade,
  work_id uuid references public.works (id) on delete cascade,
  primary key (event_id, work_id)
);
create index event_works_work on public.event_works (work_id);

create table public.event_intents (
  event_id uuid references public.events (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete cascade,
  intent public.event_intent not null,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

alter table public.events enable row level security;
alter table public.event_participants enable row level security;
alter table public.event_works enable row level security;
alter table public.event_intents enable row level security;

-- Reads only; there are no write policies, so clients change these tables through the functions alone.
create policy events_select on public.events for select to authenticated
  using (hidden_at is null and not public.is_blocked(auth.uid(), creator_id));
create policy event_works_select on public.event_works for select to authenticated
  using (exists (select 1 from public.events e where e.id = event_id));
create policy event_participants_select on public.event_participants for select to authenticated
  using (status = 'confirmed' or account_id = auth.uid()
    or exists (select 1 from public.events e where e.id = event_id and e.creator_id = auth.uid()));
create policy event_intents_select on public.event_intents for select to authenticated
  using (user_id = auth.uid());

-- Writers (author features on) and publications create events; publications may before approval.
create function public.event_actor() returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if exists (select 1 from public.publishers p where p.id = auth.uid())
     or exists (select 1 from public.profiles p where p.id = auth.uid() and p.author_enabled) then
    return auth.uid();
  end if;
  raise exception 'not allowed' using errcode = '42501';
end $$;
revoke execute on function public.event_actor() from public, anon, authenticated;

-- Writes the event's fields, books and participants from the app's input; shared by create and update.
create function public.write_event(event_id uuid, input jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  starts timestamptz;
  ends timestamptz;
  lat double precision := (input->>'lat')::double precision;
  lng double precision := (input->>'lng')::double precision;
  zone text := input->>'timezone';
  link text := nullif(btrim(input->>'registrationUrl'), '');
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
     or (link is not null and link !~ '^https://') then
    raise exception 'invalid event' using errcode = '22023';
  end if;

  update public.events e set
    title = btrim(input->>'title'),
    description = nullif(btrim(input->>'description'), ''),
    starts_at = starts, ends_at = ends, timezone = zone,
    venue = nullif(btrim(input->>'venue'), ''),
    location = extensions.st_setsrid(extensions.st_makepoint(lng, lat), 4326)::extensions.geography,
    registration_url = link, updated_at = now()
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

create function public.create_event(input jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := public.event_actor();
  new_id uuid;
begin
  -- Placeholder values that write_event replaces in the same transaction; any creatorId in the input is ignored.
  insert into public.events (creator_id, title, starts_at, timezone, location)
    values (actor, 'event', now(), 'UTC', 'POINT(0 0)') returning id into new_id;
  insert into public.event_participants (event_id, account_id, status) values (new_id, actor, 'confirmed');
  perform public.write_event(new_id, input);
  return new_id;
end $$;

create function public.update_event(id uuid, input jsonb) returns void
language plpgsql security definer set search_path = '' as $$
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
  before := concat_ws('|', e.title, e.description, e.starts_at, e.ends_at, e.timezone, e.venue, e.location::text, e.registration_url);
  perform public.write_event(e.id, input);
  select concat_ws('|', x.title, x.description, x.starts_at, x.ends_at, x.timezone, x.venue, x.location::text, x.registration_url)
    into after from public.events x where x.id = e.id;
  if after is distinct from before then
    select array_agg(i.user_id) into recipients from public.event_intents i where i.event_id = e.id;
    if recipients is not null then
      perform public.enqueue_event('event_changed', e.id, 'event_changed:' || e.id || ':' || md5(after), recipients, '{in_app}');
    end if;
  end if;
end $$;

create function public.cancel_event(id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  e public.events;
  recipients uuid[];
begin
  select * into e from public.events x where x.id = cancel_event.id for update;
  if e.id is null or e.creator_id <> auth.uid() then raise exception 'not allowed' using errcode = '42501'; end if;
  if e.cancelled_at is not null then return; end if;
  update public.events x set cancelled_at = now(), updated_at = now() where x.id = e.id;
  select array_agg(i.user_id) into recipients from public.event_intents i where i.event_id = e.id;
  if recipients is not null then
    perform public.enqueue_event('event_cancelled', e.id, 'event_cancelled:' || e.id, recipients, '{in_app}');
  end if;
end $$;

create function public.confirm_event_participant(event_id uuid, accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.event_participants p
    set status = case when accept then 'confirmed'::public.link_status else 'declined'::public.link_status end
    where p.event_id = confirm_event_participant.event_id and p.account_id = auth.uid() and p.status = 'pending';
  if not found then raise exception 'no invitation' using errcode = 'P0002'; end if;
end $$;

create function public.set_event_intent(event_id uuid, intent public.event_intent) returns void
language plpgsql security definer set search_path = '' as $$
declare
  e public.events;
begin
  select * into e from public.events x where x.id = set_event_intent.event_id
    and x.hidden_at is null and not public.is_blocked(auth.uid(), x.creator_id);
  if e.id is null then raise exception 'no event' using errcode = 'P0002'; end if;
  -- Intents belong to people's profiles; the creator does not mark their own event.
  if not exists (select 1 from public.profiles p where p.id = auth.uid()) or e.creator_id = auth.uid() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if e.cancelled_at is not null then raise exception 'cancelled' using errcode = '22023'; end if;
  if intent is null then
    delete from public.event_intents i where i.event_id = e.id and i.user_id = auth.uid();
  else
    insert into public.event_intents (event_id, user_id, intent) values (e.id, auth.uid(), intent)
      on conflict on constraint event_intents_pkey do update set intent = excluded.intent;
  end if;
end $$;

-- The event page. Null when hidden, missing or blocked either way.
create function public.event_detail(id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', e.id, 'title', e.title, 'description', e.description, 'startsAt', e.starts_at, 'endsAt', e.ends_at,
    'timezone', e.timezone, 'venue', e.venue,
    'lat', extensions.st_y(e.location::extensions.geometry), 'lng', extensions.st_x(e.location::extensions.geometry),
    'registrationUrl', e.registration_url, 'cancelled', e.cancelled_at is not null, 'isCreator', e.creator_id = auth.uid(),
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

-- Everything on the map for the caller. 05.2 adds discoveries to the same columns.
-- shortcut: all upcoming items in one response, add a bbox argument when it passes a few hundred rows
create function public.map_items() returns table (
  kind text, id uuid, title text, lat double precision, lng double precision, starts_at timestamptz, timezone text,
  venue text, cancelled boolean, creator_id uuid, creator_name text, hint text, followed boolean, unlocked boolean)
language sql stable security definer set search_path = '' as $$
  select 'event', e.id, e.title, extensions.st_y(e.location::extensions.geometry), extensions.st_x(e.location::extensions.geometry),
    e.starts_at, e.timezone, e.venue, e.cancelled_at is not null, e.creator_id, public.account_name(e.creator_id), null::text,
    exists (select 1 from public.follows f where f.follower_id = auth.uid() and (f.followed_id = e.creator_id
      or exists (select 1 from public.event_participants p
        where p.event_id = e.id and p.account_id = f.followed_id and p.status = 'confirmed'))),
    false
  from public.events e
  where auth.uid() is not null and e.hidden_at is null and not public.is_blocked(auth.uid(), e.creator_id)
    and coalesce(e.ends_at, e.starts_at) > now() - interval '1 day'
  order by e.starts_at;
$$;

create function public.my_event_invitations() returns table (id uuid, title text, starts_at timestamptz, timezone text, creator_name text)
language sql stable security definer set search_path = '' as $$
  select e.id, e.title, e.starts_at, e.timezone, public.account_name(e.creator_id)
  from public.event_participants p join public.events e on e.id = p.event_id
  where p.account_id = auth.uid() and p.status = 'pending' and e.cancelled_at is null and e.hidden_at is null
    and coalesce(e.ends_at, e.starts_at) > now() and not public.is_blocked(auth.uid(), e.creator_id)
  order by e.starts_at;
$$;

do $$
declare f text;
begin
  foreach f in array array['create_event(jsonb)', 'update_event(uuid, jsonb)', 'cancel_event(uuid)',
    'confirm_event_participant(uuid, boolean)', 'set_event_intent(uuid, public.event_intent)', 'event_detail(uuid)',
    'map_items()', 'my_event_invitations()'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
