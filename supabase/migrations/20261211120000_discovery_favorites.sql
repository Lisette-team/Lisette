-- A reader's favourite discoveries, chosen from the ones they have unlocked. Clients reach the table through functions only.
create table public.discovery_favorites (
  discovery_id uuid not null references public.discoveries (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (discovery_id, user_id)
);
alter table public.discovery_favorites enable row level security;

create function public.set_discovery_favorite(discovery_id uuid, favorite boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if not favorite then
    delete from public.discovery_favorites f where f.discovery_id = set_discovery_favorite.discovery_id and f.user_id = auth.uid();
    return;
  end if;
  if not exists (select 1 from public.discovery_unlocks u join public.discoveries d on d.id = u.discovery_id
    where u.discovery_id = set_discovery_favorite.discovery_id and u.user_id = auth.uid() and d.removed_at is null and d.hidden_at is null) then
    raise exception 'only a discovery you unlocked can be a favourite' using errcode = '42501';
  end if;
  insert into public.discovery_favorites (discovery_id, user_id) values (set_discovery_favorite.discovery_id, auth.uid()) on conflict do nothing;
end;
$$;

-- The collection now says which rows are favourites; the order stays by unlock date, newest first.
drop function public.my_discoveries();
create function public.my_discoveries() returns table (id uuid, title text, creator_name text, unlocked_at timestamptz, removed boolean, favorite boolean)
language sql stable security definer set search_path = '' as $$
  select d.id, d.title, public.account_name(d.creator_id), u.unlocked_at, d.removed_at is not null,
    exists (select 1 from public.discovery_favorites f where f.discovery_id = d.id and f.user_id = auth.uid())
  from public.discovery_unlocks u join public.discoveries d on d.id = u.discovery_id
  where u.user_id = auth.uid() and d.hidden_at is null and not public.is_blocked(auth.uid(), d.creator_id)
  order by u.unlocked_at desc;
$$;

do $$
declare f text;
begin
  foreach f in array array['set_discovery_favorite(uuid, boolean)', 'my_discoveries()'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
