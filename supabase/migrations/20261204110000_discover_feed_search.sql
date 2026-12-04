-- Discover's posts (first version for review, 2026-12-04): the "everyone" feed, optionally narrowed to posts and
-- excerpts whose text (or linked book's title) contains what the person typed. Home keeps the followed feed.
drop function public.feed_page(timestamptz, uuid, int, text);

create function public.feed_page(before_at timestamptz default null, before_id uuid default null,
  page_size int default 20, scope text default 'following', query text default null) returns setof jsonb
language plpgsql stable set search_path = '' as $$
declare
  term text := btrim(query);
  pattern text;
begin
  if scope is null or scope not in ('following', 'everyone') then
    raise exception 'unknown feed scope' using errcode = '22023';
  end if;
  if term is not null and char_length(term) not between 2 and 100 then
    raise exception 'query must be 2 to 100 characters' using errcode = '22023';
  end if;
  -- What people type is matched literally: ilike wildcards are escaped.
  pattern := '%' || replace(replace(replace(term, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  return query
  select public.post_card(c.id)
  from public.contents c
  left join public.works w on w.id = c.work_id
  where (c.kind = 'post' or (c.kind = 'excerpt' and exists (select 1 from public.excerpts e where e.content_id = c.id and e.published_version_id is not null)))
    and (scope = 'everyone' or c.account_id = auth.uid()
      or exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.followed_id = c.account_id))
    and public.can_view_content(c.id)
    -- Through the works table's row security a private book's row is simply missing, so not a left join's null.
    and (c.work_id is null or exists (select 1 from public.works pw where pw.id = c.work_id and (pw.visibility = 'public' or pw.owner_id = auth.uid())))
    and (term is null
      or w.title ilike pattern
      or exists (select 1 from public.posts p where p.content_id = c.id and p.body ilike pattern)
      or exists (select 1 from public.excerpts e join public.text_versions v on v.id = e.published_version_id
                 where e.content_id = c.id and public.plain_text(v.body) ilike pattern))
    and (before_at is null or (c.created_at, c.id) < (before_at, before_id))
  order by c.created_at desc, c.id desc
  limit least(greatest(page_size, 1), 50);
end;
$$;
