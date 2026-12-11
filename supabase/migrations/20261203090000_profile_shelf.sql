-- Profile page (2026-12-03). The author's shelf and Work in progress come from one function, a work can carry
-- the colour its spine has on that shelf, and what an author shared is one list that filters by kind.
-- get_profile and profile_posts stay as they are.

-- 0..6 index the seven spine colours of the Library shelf; null means the automatic colour (from the title).
alter table public.works add column spine_color smallint check (spine_color between 0 and 6);

create function public.set_work_spine_color(work_id uuid, color smallint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.works w set spine_color = set_work_spine_color.color
  where w.id = set_work_spine_color.work_id and w.owner_id = auth.uid();
  if not found then
    raise exception 'work not found' using errcode = 'P0002';
  end if;
end;
$$;

-- The author's own works as the profile shows them: published ones go on the shelf, the rest are Work in
-- progress. The works policy applies (a visitor gets public pages only); the owner also gets the private ones.
create function public.profile_works(account_id uuid) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', w.id, 'title', w.title, 'coverPath', w.cover_path, 'isPublished', w.is_published,
      'visibility', w.visibility, 'spineColor', w.spine_color) order by w.created_at desc, w.id), '[]')
  from public.works w join public.profiles p on p.id = w.owner_id
  where w.owner_id = profile_works.account_id and p.author_enabled
    and (w.visibility = 'public' or w.owner_id = auth.uid())
    and auth.uid() is not null and not public.is_blocked_with(profile_works.account_id);
$$;

-- Everything an account shared, newest first: posts and published shares. `kind` keeps one of
-- post, excerpt, synopsis or beta_pages; null keeps all. What the caller may read follows can_view_content.
create function public.profile_shares(account_id uuid, kind text default null, before_at timestamptz default null,
  before_id uuid default null, page_size int default 20) returns setof jsonb
language plpgsql stable set search_path = '' as $$
begin
  if profile_shares.kind is not null and profile_shares.kind not in ('post', 'excerpt', 'synopsis', 'beta_pages') then
    raise exception 'unknown kind' using errcode = '22023';
  end if;
  return query
  select public.post_card(c.id)
  from public.contents c left join public.excerpts e on e.content_id = c.id
  where c.account_id = profile_shares.account_id and public.can_view_content(c.id)
    and (c.kind = 'post' or e.published_version_id is not null)
    and (profile_shares.kind is null
         or profile_shares.kind = case when c.kind = 'post' then 'post' else e.share_kind::text end)
    and (profile_shares.before_at is null or (c.created_at, c.id) < (profile_shares.before_at, profile_shares.before_id))
  order by c.created_at desc, c.id desc
  limit least(greatest(profile_shares.page_size, 1), 50);
end;
$$;
