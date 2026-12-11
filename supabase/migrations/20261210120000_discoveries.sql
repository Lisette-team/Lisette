-- 05.2: literary discoveries on the map. Tables from database design §8 ("Hartă" card); every write goes through
-- the functions below, which read the caller from auth.uid(). A discovery is separate from events (2026-12-10).

create table public.discoveries (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.accounts (id) on delete cascade,
  title text not null check (btrim(title) <> '' and char_length(title) <= 120),
  hint text not null default '' check (char_length(hint) <= 300),
  location extensions.geography(Point, 4326) not null,
  work_id uuid references public.works (id),
  stopped_at timestamptz,
  removed_at timestamptz,
  hidden_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index discoveries_location on public.discoveries using gist (location);
create index discoveries_creator on public.discoveries (creator_id);

create table public.discovery_variants (
  id uuid primary key default gen_random_uuid(),
  discovery_id uuid not null references public.discoveries (id) on delete cascade,
  current_version_id uuid,
  active boolean not null default true
);
create index discovery_variants_discovery on public.discovery_variants (discovery_id);

-- Immutable: an edit adds a version, so what a reader was given never changes.
create table public.discovery_variant_versions (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null references public.discovery_variants (id) on delete cascade,
  body text check (char_length(body) <= 15000 and char_length(public.plain_text(body)) <= 5000),
  image_paths text[] not null default '{}' check (cardinality(image_paths) <= 3),
  -- The published excerpt this text was copied from, when it is one; its approval stays linked through sharing_request_id.
  text_version_id uuid references public.text_versions (id),
  sharing_request_id uuid references public.sharing_requests (id),
  created_at timestamptz not null default now(),
  check ((body is not null and btrim(public.plain_text(body)) <> '') or cardinality(image_paths) > 0)
);
alter table public.discovery_variants add foreign key (current_version_id) references public.discovery_variant_versions (id);
create index discovery_variant_versions_variant on public.discovery_variant_versions (variant_id);

create table public.discovery_unlocks (
  discovery_id uuid not null references public.discoveries (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  variant_version_id uuid not null references public.discovery_variant_versions (id),
  unlocked_at timestamptz not null default now(),
  primary key (discovery_id, user_id)
);
create index discovery_unlocks_user on public.discovery_unlocks (user_id, unlocked_at desc);

alter table public.discoveries enable row level security;
alter table public.discovery_variants enable row level security;
alter table public.discovery_variant_versions enable row level security;
alter table public.discovery_unlocks enable row level security;

-- Reads of the map-visible columns only; the variants and unlocks have no policy, so clients reach them through the functions alone.
create policy discoveries_select on public.discoveries for select to authenticated
  using (removed_at is null and hidden_at is null and not public.is_blocked(auth.uid(), creator_id));

-- Private bucket: creators upload into their own folder; nobody reads directly. The discovery-asset Edge Function signs URLs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('discovery-assets', 'discovery-assets', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']);
create policy discovery_assets_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'discovery-assets' and (storage.foldername(name))[1] = auth.uid()::text);

-- Creates or edits a discovery and its variants from the app's input. Variants left out of the input become inactive, never deleted.
create function public.save_discovery(input jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := public.event_actor();
  did uuid := nullif(input->>'id', '')::uuid;
  ttl text := btrim(input->>'title');
  hnt text := coalesce(btrim(input->>'hint'), '');
  lat double precision := (input->>'lat')::double precision;
  lng double precision := (input->>'lng')::double precision;
  wid uuid := nullif(input->>'workId', '')::uuid;
  v jsonb;
  vid uuid;
  ver uuid;
  cur public.discovery_variant_versions;
  new_body text;
  new_paths text[];
  new_tv uuid;
  new_sr uuid;
  kept uuid[] := '{}';
  p text;
begin
  if coalesce(ttl, '') = '' or char_length(ttl) > 120 or char_length(hnt) > 300
     or lat is null or lng is null or lat not between -90 and 90 or lng not between -180 and 180
     or jsonb_typeof(input->'variants') is distinct from 'array' then
    raise exception 'invalid discovery' using errcode = '22023';
  end if;
  if wid is not null and not exists (select 1 from public.works w where w.id = wid and w.visibility = 'public') then
    raise exception 'invalid book' using errcode = '22023';
  end if;

  if did is null then
    insert into public.discoveries (creator_id, title, hint, location, work_id)
      values (actor, ttl, hnt, extensions.st_setsrid(extensions.st_makepoint(lng, lat), 4326)::extensions.geography, wid)
      returning id into did;
  else
    update public.discoveries d set title = ttl, hint = hnt, work_id = wid,
      location = extensions.st_setsrid(extensions.st_makepoint(lng, lat), 4326)::extensions.geography, updated_at = now()
      where d.id = did and d.creator_id = actor and d.removed_at is null;
    if not found then
      raise exception 'not allowed' using errcode = '42501';
    end if;
  end if;

  for v in select value from jsonb_array_elements(input->'variants') loop
    new_body := nullif(v->>'body', '');
    new_paths := coalesce((select array_agg(x order by o) from jsonb_array_elements_text(coalesce(v->'imagePaths', '[]')) with ordinality t(x, o)), '{}');
    new_tv := nullif(v->>'textVersionId', '')::uuid;
    new_sr := null;

    foreach p in array new_paths loop
      if p not like actor::text || '/%' or not exists (select 1 from storage.objects o where o.bucket_id = 'discovery-assets' and o.name = p) then
        raise exception 'invalid image' using errcode = '22023';
      end if;
    end loop;

    if new_tv is not null then
      -- Only the creator's own excerpt that is already published to everyone; its text is copied unchanged.
      select tv.body into new_body
        from public.text_versions tv join public.excerpts e on e.content_id = tv.excerpt_id
        join public.contents c on c.id = e.content_id
        where tv.id = new_tv and e.published_version_id = tv.id and e.audience = 'public' and c.account_id = actor and c.deleted_at is null;
      if not found then
        raise exception 'not allowed' using errcode = '42501';
      end if;
      select r.id into new_sr from public.sharing_requests r where r.text_version_id = new_tv;
    end if;

    if new_body is null and cardinality(new_paths) = 0 then
      raise exception 'empty variant' using errcode = '22023';
    end if;
    if new_body is not null and (char_length(new_body) > 15000 or char_length(public.plain_text(new_body)) > 5000) then
      raise exception 'text too long' using errcode = '22023';
    end if;
    if cardinality(new_paths) > 3 then
      raise exception 'too many images' using errcode = '22023';
    end if;

    vid := nullif(v->>'id', '')::uuid;
    if vid is null then
      insert into public.discovery_variants (discovery_id, active) values (did, coalesce((v->>'active')::boolean, true)) returning id into vid;
    else
      update public.discovery_variants dv set active = coalesce((v->>'active')::boolean, true)
        where dv.id = vid and dv.discovery_id = did;
      if not found then
        raise exception 'invalid variant' using errcode = '22023';
      end if;
    end if;
    kept := kept || vid;

    select * into cur from public.discovery_variant_versions x
      where x.id = (select dv.current_version_id from public.discovery_variants dv where dv.id = vid);
    if cur.id is null or cur.body is distinct from new_body or cur.image_paths <> new_paths
       or cur.text_version_id is distinct from new_tv or cur.sharing_request_id is distinct from new_sr then
      insert into public.discovery_variant_versions (variant_id, body, image_paths, text_version_id, sharing_request_id)
        values (vid, new_body, new_paths, new_tv, new_sr) returning id into ver;
      update public.discovery_variants dv set current_version_id = ver where dv.id = vid;
    end if;
  end loop;

  update public.discovery_variants dv set active = false where dv.discovery_id = did and not (dv.id = any (kept));
  if not exists (select 1 from public.discovery_variants dv where dv.discovery_id = did and dv.active and dv.current_version_id is not null) then
    raise exception 'needs an active variant' using errcode = '22023';
  end if;
  return did;
end $$;

-- Closes new unlocks; collections stay.
create function public.stop_unlocks(id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.discoveries d set stopped_at = coalesce(d.stopped_at, now()), updated_at = now()
    where d.id = stop_unlocks.id and d.creator_id = auth.uid() and d.removed_at is null;
  if not found then
    raise exception 'not allowed' using errcode = '42501';
  end if;
end $$;

-- shortcut: removal blocks access, stored rows and files stay until retention after removal is decided
create function public.remove_discovery(id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.discoveries d set removed_at = coalesce(d.removed_at, now()), updated_at = now()
    where d.id = remove_discovery.id and d.creator_id = auth.uid();
  if not found then
    raise exception 'not allowed' using errcode = '42501';
  end if;
end $$;

-- What anyone may see before unlocking: no text, no image path. A removed discovery stays readable only for its creator and the people who unlocked it.
create function public.discovery_preview(id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', d.id, 'title', d.title, 'hint', d.hint,
    'lat', extensions.st_y(d.location::extensions.geometry), 'lng', extensions.st_x(d.location::extensions.geometry),
    'creator', jsonb_build_object('id', d.creator_id, 'name', public.account_name(d.creator_id)),
    'workId', d.work_id, 'stopped', d.stopped_at is not null, 'removed', d.removed_at is not null,
    'isCreator', d.creator_id = auth.uid(),
    'unlocked', exists (select 1 from public.discovery_unlocks u where u.discovery_id = d.id and u.user_id = auth.uid()))
  from public.discoveries d
  where d.id = discovery_preview.id and auth.uid() is not null and d.hidden_at is null
    and not public.is_blocked(auth.uid(), d.creator_id)
    and (d.removed_at is null or d.creator_id = auth.uid()
      or exists (select 1 from public.discovery_unlocks u where u.discovery_id = d.id and u.user_id = auth.uid()));
$$;

-- The content: the creator's variants, or the one variant a person unlocked. Null for everyone else.
create function public.discovery_content(id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  d public.discoveries;
  mine public.discovery_unlocks;
  ver public.discovery_variant_versions;
begin
  select * into d from public.discoveries x where x.id = discovery_content.id and x.hidden_at is null;
  if d.id is null or auth.uid() is null or public.is_blocked(auth.uid(), d.creator_id) then
    return null;
  end if;
  select * into mine from public.discovery_unlocks u where u.discovery_id = d.id and u.user_id = auth.uid();
  if d.creator_id <> auth.uid() and mine.user_id is null then
    return null;
  end if;
  if d.removed_at is not null then
    return jsonb_build_object('unavailable', true);
  end if;
  if d.creator_id = auth.uid() then
    return jsonb_build_object('unavailable', false, 'variants', coalesce((
      select jsonb_agg(jsonb_build_object('id', dv.id, 'active', dv.active, 'body', vv.body, 'imagePaths', to_jsonb(vv.image_paths),
        'textVersionId', vv.text_version_id) order by vv.created_at, dv.id)
      from public.discovery_variants dv join public.discovery_variant_versions vv on vv.id = dv.current_version_id
      where dv.discovery_id = d.id), '[]'::jsonb));
  end if;
  select * into ver from public.discovery_variant_versions x where x.id = mine.variant_version_id;
  return jsonb_build_object('unavailable', false, 'body', ver.body, 'imageCount', cardinality(ver.image_paths), 'unlockedAt', mine.unlocked_at);
end $$;

-- Unlocks one variant for the caller, once. The position comes from the phone, so this is an invitation, not proof of presence.
-- shortcut: thresholds are code constants, move them to a settings row if devices need tuning per region
create function public.unlock_discovery(discovery_id uuid, lat double precision, lng double precision, accuracy_m double precision, captured_at timestamptz)
returns jsonb
language plpgsql security definer set search_path = '' as $$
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
end $$;

create function public.my_discoveries() returns table (id uuid, title text, creator_name text, unlocked_at timestamptz, removed boolean)
language sql stable security definer set search_path = '' as $$
  select d.id, d.title, public.account_name(d.creator_id), u.unlocked_at, d.removed_at is not null
  from public.discovery_unlocks u join public.discoveries d on d.id = u.discovery_id
  where u.user_id = auth.uid() and d.hidden_at is null and not public.is_blocked(auth.uid(), d.creator_id)
  order by u.unlocked_at desc;
$$;

-- The caller's own excerpts already published to everyone: the only manuscript text a discovery may carry.
create function public.my_public_excerpts() returns table (text_version_id uuid, title text, body text)
language sql stable security definer set search_path = '' as $$
  select tv.id, coalesce(w.title, ''), tv.body
  from public.contents c join public.excerpts e on e.content_id = c.id
    join public.text_versions tv on tv.id = e.published_version_id
    left join public.works w on w.id = c.work_id
  where c.account_id = auth.uid() and c.deleted_at is null and e.audience = 'public'
    and char_length(public.plain_text(tv.body)) <= 5000
  order by c.created_at desc;
$$;

-- Events and discoveries in one list; a discovery shows its title, creator and hint only.
-- shortcut: all upcoming items in one response, add a bbox argument when it passes a few hundred rows
create or replace function public.map_items() returns table (
  kind text, id uuid, title text, lat double precision, lng double precision, starts_at timestamptz, timezone text,
  venue text, cancelled boolean, creator_id uuid, creator_name text, hint text, followed boolean, unlocked boolean)
language sql stable security definer set search_path = '' as $$
  select * from (
    select 'event', e.id, e.title, extensions.st_y(e.location::extensions.geometry), extensions.st_x(e.location::extensions.geometry),
      e.starts_at, e.timezone, e.venue, e.cancelled_at is not null, e.creator_id, public.account_name(e.creator_id), null::text,
      exists (select 1 from public.follows f where f.follower_id = auth.uid() and (f.followed_id = e.creator_id
        or exists (select 1 from public.event_participants p
          where p.event_id = e.id and p.account_id = f.followed_id and p.status = 'confirmed'))),
      false
    from public.events e
    where auth.uid() is not null and e.hidden_at is null and not public.is_blocked(auth.uid(), e.creator_id)
      and coalesce(e.ends_at, e.starts_at) > now() - interval '1 day'
    union all
    select 'discovery', d.id, d.title, extensions.st_y(d.location::extensions.geometry), extensions.st_x(d.location::extensions.geometry),
      null::timestamptz, null::text, null::text, false, d.creator_id, public.account_name(d.creator_id), d.hint,
      exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.followed_id = d.creator_id),
      exists (select 1 from public.discovery_unlocks u where u.discovery_id = d.id and u.user_id = auth.uid())
    from public.discoveries d
    where auth.uid() is not null and d.removed_at is null and d.stopped_at is null and d.hidden_at is null
      and not public.is_blocked(auth.uid(), d.creator_id)
  ) m (kind, id, title, lat, lng, starts_at, timezone, venue, cancelled, creator_id, creator_name, hint, followed, unlocked)
  order by m.starts_at nulls last, m.title;
$$;

do $$
declare f text;
begin
  foreach f in array array['save_discovery(jsonb)', 'stop_unlocks(uuid)', 'remove_discovery(uuid)', 'discovery_preview(uuid)',
    'discovery_content(uuid)', 'unlock_discovery(uuid, double precision, double precision, double precision, timestamptz)',
    'my_discoveries()', 'my_public_excerpts()', 'map_items()'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
