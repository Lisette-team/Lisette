-- Two fixes for Home and Discover (2026-12-17).
--
-- 1. Home showed nothing from followed writers. Excerpts are shared from a manuscript, and a manuscript's book is
--    private, so feed_page skipped every one of them. The private-book rule is there so that a post cannot name a
--    private book; an excerpt names its book on purpose (post_card gives its title and no link to the book's page),
--    so only posts stay subject to it. Who may see an excerpt is still decided by can_view_content (blocks,
--    followers-only).
-- 2. Discover listed no account until something was typed. An empty query now lists authors, readers, approved
--    publications (never the person, never someone hidden from search) and public books, alphabetically;
--    excerpts and calls still need a query.
drop function public.feed_page(timestamptz, uuid, int, text, text);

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
    -- A post never names a private book (through the works table's row security its row is simply missing, so this is
    -- not a left join's null); an excerpt does, with its own book's title.
    and (c.kind <> 'post' or c.work_id is null or exists (select 1 from public.works pw where pw.id = c.work_id and (pw.visibility = 'public' or pw.owner_id = auth.uid())))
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


create or replace function public.search_catalogue(query text, categories text[] default null, page_size int default 5, page_offset int default 0)
returns table (category text, id uuid, title text, subtitle text, body text)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  term text := btrim(coalesce(query, ''));
  pattern text;
  wanted text[] := coalesce(categories, array['author', 'reader', 'publisher', 'work', 'excerpt', 'call']);
begin
  if auth.uid() is null then
    raise exception 'sign in to search' using errcode = '42501';
  end if;
  -- An empty query browses, which only accounts and books allow.
  if char_length(term) not between 2 and 100 and not (term = '' and wanted <@ array['author', 'reader', 'publisher', 'work']) then
    raise exception 'query must be 2 to 100 characters' using errcode = '22023';
  end if;
  if not wanted <@ array['author', 'reader', 'publisher', 'work', 'excerpt', 'call'] then
    raise exception 'unknown category' using errcode = '22023';
  end if;
  if page_size not between 1 and 50 or page_offset < 0 then
    raise exception 'page size 1 to 50, offset from 0' using errcode = '22023';
  end if;
  -- What people type is matched literally: ilike wildcards are escaped.
  pattern := '%' || replace(replace(replace(term, '\', '\\'), '%', '\%'), '_', '\_') || '%';

  return query
  select r.category, r.id, r.title, r.subtitle, r.body
  from (
    select x.*, row_number() over (partition by x.category order by lower(x.title), x.id) n
    from (
      select case when p.author_enabled then 'author' else 'reader' end category, p.id,
             coalesce(p.pen_name, p.display_name) title, null::text subtitle, null::text body
      from public.profiles p
      where not p.hidden_from_search and not public.is_blocked_with(p.id) and (term <> '' or p.id <> auth.uid())
        and (p.display_name ilike pattern or p.pen_name ilike pattern)
      union all
      select 'publisher', pub.id, pub.name, pub.kind::text, null
      from public.publishers pub
      where pub.approval_status = 'approved' and not public.is_blocked_with(pub.id) and pub.name ilike pattern
      union all
      select 'work', w.id, w.title,
             coalesce(o.pen_name, o.display_name, array_to_string(w.author_names, ', ')), null
      from public.works w left join public.profiles o on o.id = w.owner_id
      where w.visibility = 'public' and (w.owner_id is null or not public.is_blocked_with(w.owner_id))
        and (w.title ilike pattern or o.pen_name ilike pattern or o.display_name ilike pattern
             or array_to_string(w.author_names, ' ') ilike pattern)
      union all
      select 'excerpt', c.id, w.title, coalesce(a.pen_name, a.display_name, pub.name), left(public.plain_text(v.body), 300)
      from public.contents c
      join public.excerpts e on e.content_id = c.id and e.share_kind = 'excerpt'
      join public.text_versions v on v.id = e.published_version_id
      left join public.works w on w.id = c.work_id
      left join public.profiles a on a.id = c.account_id
      left join public.publishers pub on pub.id = c.account_id
      where public.can_view_content(c.id) and (w.id is null or w.visibility = 'public')
        and (public.plain_text(v.body) ilike pattern or w.title ilike pattern)
      union all
      select 'call', oc.id, oc.title, oc.publisher_name, null
      from public.open_calls oc
      where not public.is_blocked_with(oc.publisher_id) and (oc.title ilike pattern or oc.publisher_name ilike pattern)
    ) x
    where x.category = any (wanted)
  ) r
  where r.n > page_offset and r.n <= page_offset + page_size
  order by r.category, r.n;
end;
$$;
