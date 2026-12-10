-- 05.3: bookshops, libraries and cafés shown on the map. Filled from Overture Maps by scripts/literary-places.py
-- (CDLA-Permissive-2.0, credit kept in `license`); clients read them through literary_places() and cannot write.
create type public.literary_place_kind as enum ('bookshop', 'library', 'cafe');

create table public.literary_places (
  id uuid primary key default gen_random_uuid(),
  source text not null,
  source_id text not null,
  name text not null check (btrim(name) <> '' and char_length(name) <= 200),
  kind public.literary_place_kind not null,
  location extensions.geography(Point, 4326) not null,
  address text check (char_length(address) <= 300),
  city text check (char_length(city) <= 100),
  confidence real check (confidence between 0 and 1),
  source_version text not null,
  license text not null,
  hidden_at timestamptz,
  created_at timestamptz not null default now(),
  unique (source, source_id)
);
create index literary_places_location on public.literary_places using gist (location);

-- No policy and no grant: the table is reached only through the function below and the import's service role.
alter table public.literary_places enable row level security;
revoke all on public.literary_places from anon, authenticated;

create function public.literary_places() returns table (id uuid, name text, kind text, lat double precision, lng double precision, address text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.name, p.kind::text, extensions.st_y(p.location::extensions.geometry), extensions.st_x(p.location::extensions.geometry), p.address
  from public.literary_places p
  where auth.uid() is not null and p.hidden_at is null
  order by p.name;
$$;
revoke execute on function public.literary_places() from public, anon;
grant execute on function public.literary_places() to authenticated;
