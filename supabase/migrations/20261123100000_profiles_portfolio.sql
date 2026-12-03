-- 03.2: public profiles (S-10, S-11, S-13), the author portfolio (S-12) and author/publication
-- associations (S-15). A profile never shows files, submissions, contacts, evaluations or pending
-- associations: every read below goes through the existing row policies of the caller.

create type public.portfolio_kind as enum ('book', 'newspaper', 'magazine', 'anthology');

create table public.portfolio_entries (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  kind public.portfolio_kind not null,
  title text not null check (btrim(title) <> '' and char_length(title) <= 200),
  outlet text check (char_length(outlet) <= 200),
  -- The upper bound (the current year) moves, so save_portfolio_entry checks it.
  year smallint check (year >= 1800),
  url text check (url ~ '^https://\S+$'),
  work_id uuid references public.works (id) on delete set null,
  created_at timestamptz not null default now()
);

create index portfolio_entries_author on public.portfolio_entries (author_id);

create table public.author_publisher_associations (
  id uuid primary key default gen_random_uuid(),
  publisher_id uuid not null references public.publishers (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  status public.link_status not null default 'pending',
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  unique (publisher_id, author_id)
);

create index author_publisher_associations_author on public.author_publisher_associations (author_id);

alter table public.portfolio_entries enable row level security;
alter table public.author_publisher_associations enable row level security;

-- Every write goes through the functions below.
revoke insert, update, delete on public.portfolio_entries, public.author_publisher_associations
  from anon, authenticated;

-- Self-reported and public, except across a block.
create policy portfolio_entries_select on public.portfolio_entries
  for select to authenticated using (not public.is_blocked_with(author_id));

-- Public only once confirmed; the two parties always see their own request.
create policy author_publisher_associations_select on public.author_publisher_associations
  for select to authenticated
  using (author_id = auth.uid() or publisher_id = auth.uid()
    or (status = 'confirmed' and not public.is_blocked_with(author_id) and not public.is_blocked_with(publisher_id)));

-- Adds (entry_id null) or edits one of the caller's portfolio entries. A new entry tells followers.
create function public.save_portfolio_entry(entry_id uuid, kind public.portfolio_kind, title text, outlet text,
  year int, url text, work_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  saved uuid;
  recipients uuid[];
begin
  if not exists (select 1 from public.profiles p where p.id = auth.uid() and p.author_enabled) then
    raise exception 'only an author has a portfolio' using errcode = '42501';
  end if;
  if save_portfolio_entry.year is not null
     and (save_portfolio_entry.year < 1800 or save_portfolio_entry.year > extract(year from now())) then
    raise exception 'the year must be between 1800 and this year' using errcode = '22023';
  end if;
  -- A private title must not leak through a portfolio link.
  if save_portfolio_entry.work_id is not null and not exists (
    select 1 from public.works w where w.id = save_portfolio_entry.work_id and w.visibility = 'public') then
    raise exception 'only a public work can be linked' using errcode = '42501';
  end if;

  if save_portfolio_entry.entry_id is null then
    insert into public.portfolio_entries (author_id, kind, title, outlet, year, url, work_id)
    values (auth.uid(), save_portfolio_entry.kind, btrim(save_portfolio_entry.title),
            nullif(btrim(save_portfolio_entry.outlet), ''), save_portfolio_entry.year,
            nullif(btrim(save_portfolio_entry.url), ''), save_portfolio_entry.work_id)
    returning id into saved;
    select coalesce(array_agg(f.follower_id), '{}'::uuid[]) into recipients
    from public.follows f where f.followed_id = auth.uid() and not public.is_blocked(f.follower_id, auth.uid());
    perform public.enqueue_event('author_published', saved, 'author_published:portfolio:' || saved, recipients, '{in_app}');
  else
    update public.portfolio_entries e
    set kind = save_portfolio_entry.kind, title = btrim(save_portfolio_entry.title),
        outlet = nullif(btrim(save_portfolio_entry.outlet), ''), year = save_portfolio_entry.year,
        url = nullif(btrim(save_portfolio_entry.url), ''), work_id = save_portfolio_entry.work_id
    where e.id = save_portfolio_entry.entry_id and e.author_id = auth.uid()
    returning e.id into saved;
    if saved is null then
      raise exception 'portfolio entry not found' using errcode = 'P0002';
    end if;
  end if;
  return saved;
end;
$$;

create function public.delete_portfolio_entry(entry_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.portfolio_entries e where e.id = delete_portfolio_entry.entry_id and e.author_id = auth.uid();
  if not found then
    raise exception 'portfolio entry not found' using errcode = 'P0002';
  end if;
end;
$$;

-- Work in progress is the author's explicit choice: a project is private until the author shows it.
-- Only the author's own projects; catalogue books have no owner and stay public.
create function public.set_work_visibility(work_id uuid, visibility public.work_visibility) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.works w set visibility = set_work_visibility.visibility
  where w.id = set_work_visibility.work_id and w.owner_id = auth.uid() and w.source = 'author';
  if not found then
    raise exception 'work not found' using errcode = 'P0002';
  end if;
end;
$$;

-- A publication asks to list an author as one of its own. Asking again returns the same request,
-- whatever its answer was, so a declined author is not asked repeatedly.
create function public.propose_association(author_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  request uuid;
begin
  if not exists (select 1 from public.publishers p where p.id = auth.uid()) then
    raise exception 'only a publication proposes an association' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles p where p.id = propose_association.author_id and p.author_enabled) then
    raise exception 'only an author can be associated' using errcode = '22023';
  end if;
  if public.is_blocked(auth.uid(), propose_association.author_id) then
    raise exception 'blocked' using errcode = '42501';
  end if;
  insert into public.author_publisher_associations (publisher_id, author_id)
  values (auth.uid(), propose_association.author_id)
  on conflict on constraint author_publisher_associations_publisher_id_author_id_key do nothing
  returning id into request;
  if request is null then
    select a.id into request from public.author_publisher_associations a
    where a.publisher_id = auth.uid() and a.author_id = propose_association.author_id;
  end if;
  perform public.enqueue_event('association_proposed', request, 'association_proposed:' || request,
    array[propose_association.author_id], '{in_app}');
  return request;
end;
$$;

-- The author answers once; only a confirmed association is public.
create function public.confirm_association(association_id uuid, accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  a public.author_publisher_associations;
begin
  select * into a from public.author_publisher_associations x
  where x.id = confirm_association.association_id and x.author_id = auth.uid()
  for update;
  if a.id is null then
    raise exception 'association request not found' using errcode = 'P0002';
  end if;
  if a.status <> 'pending' then
    raise exception 'this request is already answered' using errcode = '22023';
  end if;
  update public.author_publisher_associations x
  set status = case when confirm_association.accept then 'confirmed' else 'declined' end::public.link_status,
      responded_at = now()
  where x.id = a.id;
  perform public.enqueue_event('association_answered', a.id, 'association_answered:' || a.id,
    array[a.publisher_id], '{in_app}');
end;
$$;

revoke all on function public.save_portfolio_entry(uuid, public.portfolio_kind, text, text, int, text, uuid),
  public.delete_portfolio_entry(uuid), public.set_work_visibility(uuid, public.work_visibility),
  public.propose_association(uuid), public.confirm_association(uuid, boolean) from public, anon;
grant execute on function public.save_portfolio_entry(uuid, public.portfolio_kind, text, text, int, text, uuid),
  public.delete_portfolio_entry(uuid), public.set_work_visibility(uuid, public.work_visibility),
  public.propose_association(uuid), public.confirm_association(uuid, boolean) to authenticated;

-- A profile as the app shows it (S-10, S-11, S-13). Security invoker: works, contents, library entries,
-- associations and calls are filtered by their own policies for the caller. Null for an unknown account.
-- Across a block either side gets only the name and the block state, so the blocker can undo it.
create function public.get_profile(account_id uuid) returns jsonb
language plpgsql stable set search_path = '' as $$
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
      'publisher', (select jsonb_build_object('kind', pub.kind, 'intro', pub.intro, 'website', pub.website,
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
$$;

-- The account's own posts on its profile, newest first, paginated like the feed.
create function public.profile_posts(account_id uuid, before_at timestamptz default null, before_id uuid default null,
  page_size int default 20) returns setof jsonb
language sql stable set search_path = '' as $$
  select public.post_card(c.id)
  from public.contents c
  where c.kind = 'post' and c.account_id = profile_posts.account_id
    and (profile_posts.before_at is null or (c.created_at, c.id) < (profile_posts.before_at, profile_posts.before_id))
  order by c.created_at desc, c.id desc
  limit least(greatest(profile_posts.page_size, 1), 50);
$$;
