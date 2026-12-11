-- Search in Discover (06.3, first version for review, 2026-12-04). One search over authors, readers,
-- publications, books/works, excerpts and open calls; the app asks only for the categories the person may
-- see (readers get no calls). Events join once the events table exists (05.1).
-- A person can hide from search: they no longer appear as an author or reader result; their profile still
-- opens from their posts and comments, and their public works and excerpts are still found.
alter table public.profiles add column hidden_from_search boolean not null default false;
grant update (hidden_from_search) on public.profiles to authenticated;

create function public.search_catalogue(query text, categories text[] default null, page_size int default 5, page_offset int default 0)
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
  if char_length(term) not between 2 and 100 then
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
      where not p.hidden_from_search and not public.is_blocked_with(p.id)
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

revoke execute on function public.search_catalogue(text, text[], int, int) from public, anon;
grant execute on function public.search_catalogue(text, text[], int, int) to authenticated;
