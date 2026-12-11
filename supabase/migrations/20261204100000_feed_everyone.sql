-- Home feed scope (first version for review, 2026-12-04). "following" is the feed as before: the person's own
-- posts and those of the accounts they follow. "everyone" adds every account's posts and published excerpts,
-- still newest first, with no ranking. Both skip what post_card would not show (blocked accounts,
-- followers-only excerpts for non-followers, private books), so a page never holds empty cards.
drop function public.feed_page(timestamptz, uuid, int);

create function public.feed_page(before_at timestamptz default null, before_id uuid default null,
  page_size int default 20, scope text default 'following') returns setof jsonb
language plpgsql stable set search_path = '' as $$
begin
  if scope is null or scope not in ('following', 'everyone') then
    raise exception 'unknown feed scope' using errcode = '22023';
  end if;
  return query
  select public.post_card(c.id)
  from public.contents c
  where (c.kind = 'post' or (c.kind = 'excerpt' and exists (select 1 from public.excerpts e where e.content_id = c.id and e.published_version_id is not null)))
    and (scope = 'everyone' or c.account_id = auth.uid()
      or exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.followed_id = c.account_id))
    and public.can_view_content(c.id)
    and (c.work_id is null or exists (select 1 from public.works w where w.id = c.work_id and (w.visibility = 'public' or w.owner_id = auth.uid())))
    and (before_at is null or (c.created_at, c.id) < (before_at, before_id))
  order by c.created_at desc, c.id desc
  limit least(greatest(page_size, 1), 50);
end;
$$;
