-- An optional place on a profile (2026-12-17): a city a writer or a publication chooses to show, searched like the
-- places on the map. Only the name is kept (no coordinates), and only the owner writes it, like the bio.
alter table public.profiles add column location text check (location is null or char_length(location) between 1 and 120);
alter table public.publishers add column location text check (location is null or char_length(location) between 1 and 120);
grant update (location) on public.profiles to authenticated;
grant update (location), select (location) on public.publishers to authenticated;

CREATE OR REPLACE FUNCTION public.get_profile(account_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  -- accounts rows are owner-only, so the kind comes from whichever public extension exists.
  acc record;
  p public.profiles;
  base jsonb;
begin
  select * into p from public.profiles x where x.id = get_profile.account_id;
  if p.id is not null then
    select p.id, 'person'::public.account_kind as kind into acc;
  else
    select pub.id, 'publisher'::public.account_kind as kind into acc
    from public.publishers pub where pub.id = get_profile.account_id;
    if acc.id is null then
      return null;
    end if;
  end if;

  base := jsonb_build_object(
    'id', acc.id,
    'kind', acc.kind,
    'name', public.account_name(acc.id),
    'isMe', acc.id = auth.uid(),
    'avatarPath', coalesce(p.avatar_path, (select pub.logo_path from public.publishers pub where pub.id = acc.id)),
    'blocked', exists (select 1 from public.blocks b where b.blocker_id = auth.uid() and b.blocked_id = acc.id));

  if acc.id <> auth.uid() and public.is_blocked_with(acc.id) then
    return base || jsonb_build_object('unavailable', true);
  end if;

  base := base || jsonb_build_object(
    'unavailable', false,
    'following', exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.followed_id = acc.id));

  if acc.kind = 'publisher' then
    return base || jsonb_build_object(
      'publisher', (select jsonb_build_object('kind', pub.kind, 'intro', pub.intro, 'website', pub.website, 'location', pub.location,
                      'approved', pub.approval_status = 'approved',
                      'genreIds', coalesce((select jsonb_agg(pg.genre_id) from public.publisher_genres pg
                                            where pg.publisher_id = pub.id), '[]'))
                    from public.publishers pub where pub.id = acc.id),
      'openCalls', (select coalesce(jsonb_agg(jsonb_build_object('id', oc.id, 'title', oc.title, 'closesAt', oc.closes_at)
                                     order by oc.closes_at nulls last, oc.title), '[]')
                    from public.open_calls oc where oc.publisher_id = acc.id),
      'authors', (select coalesce(jsonb_agg(jsonb_build_object('id', a.author_id, 'name', public.account_name(a.author_id))
                                   order by a.responded_at), '[]')
                  from public.author_publisher_associations a
                  where a.publisher_id = acc.id and a.status = 'confirmed'),
      'books', (select coalesce(jsonb_agg(public.work_card(w) order by w.title), '[]')
                from public.work_publishers wp join public.works w on w.id = wp.work_id
                where wp.publisher_id = acc.id and wp.status = 'confirmed'));
  end if;

  return base || jsonb_build_object(
    'displayName', p.display_name,
    'penName', p.pen_name,
    'location', p.location,
    'bio', p.bio,
    'links', p.links,
    'isAuthor', p.author_enabled,
    -- Projects the author chose to show, each with the excerpts this caller may read.
    'workInProgress', (select coalesce(jsonb_agg(jsonb_build_object(
                          'workId', w.id, 'title', w.title, 'description', w.description,
                          'excerpts', (select coalesce(jsonb_agg(public.post_card(c.id) order by c.created_at desc), '[]')
                                       from public.contents c
                                       join public.excerpts e on e.content_id = c.id
                                       where c.work_id = w.id and c.account_id = acc.id
                                         and e.published_version_id is not null))
                        order by w.updated_at desc), '[]')
                       from public.works w
                       where p.author_enabled and w.owner_id = acc.id and w.visibility = 'public' and not w.is_published),
    -- Readable excerpts of every other work, grouped by that work.
    'excerptGroups', (select coalesce(jsonb_agg(jsonb_build_object('workId', g.work_id, 'title', g.title, 'excerpts', g.cards)
                                       order by g.latest desc), '[]')
                      from (select c.work_id, w.title, max(c.created_at) latest,
                                   jsonb_agg(public.post_card(c.id) order by c.created_at desc) cards
                            from public.contents c
                            join public.excerpts e on e.content_id = c.id
                            join public.works w on w.id = c.work_id
                            where c.account_id = acc.id and e.published_version_id is not null
                              and not (w.owner_id = acc.id and w.visibility = 'public' and not w.is_published)
                            group by c.work_id, w.title) g),
    'portfolio', (select coalesce(jsonb_agg(jsonb_build_object(
                     'id', pe.id, 'kind', pe.kind, 'title', pe.title, 'outlet', pe.outlet, 'year', pe.year,
                     'url', pe.url, 'workId', pe.work_id)
                   order by pe.year desc nulls last, pe.created_at desc), '[]')
                  from public.portfolio_entries pe where pe.author_id = acc.id),
    'inspirations', (select coalesce(jsonb_agg(public.work_card(w) order by le.updated_at desc), '[]')
                     from public.library_entries le join public.works w on w.id = le.work_id
                     where p.author_enabled and le.user_id = acc.id and le.is_public and le.is_inspiration),
    -- A reader shows the public part of the library; an author shows Inspirations instead.
    'library', (select coalesce(jsonb_agg(public.work_card(w) || jsonb_build_object('shelf', le.shelf)
                                 order by le.updated_at desc), '[]')
                from public.library_entries le join public.works w on w.id = le.work_id
                where not p.author_enabled and le.user_id = acc.id and le.is_public),
    'publications', (select coalesce(jsonb_agg(jsonb_build_object('id', a.publisher_id, 'name', public.account_name(a.publisher_id))
                                      order by a.responded_at), '[]')
                     from public.author_publisher_associations a
                     where a.author_id = acc.id and a.status = 'confirmed'));
end;
$function$;
