-- 03.4 Beta-readers: chosen pages of one manuscript version for invited readers, read in the app only.
-- Rows are written only by the functions below. The derived PDF path is server-only.
create type public.beta_invite_status as enum ('invited', 'accepted', 'declined', 'revoked');

create table public.beta_shares (
  id uuid primary key default gen_random_uuid(),
  work_id uuid not null references public.works (id),
  version_id uuid not null references public.manuscript_versions (id),
  page_ranges int4multirange not null check (not isempty(page_ranges) and lower(page_ranges) >= 1 and not upper_inf(page_ranges)),
  derived_path text,
  created_at timestamptz not null default now(),
  -- Set once the pages exist and every applicable approval is in; later restrictions do not hide it.
  activated_at timestamptz,
  check (activated_at is null or derived_path is not null)
);
create index beta_shares_work on public.beta_shares (work_id);

create table public.beta_share_readers (
  share_id uuid not null references public.beta_shares (id) on delete cascade,
  reader_id uuid not null references public.profiles (id),
  status public.beta_invite_status not null default 'invited',
  responded_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (share_id, reader_id)
);
create index beta_share_readers_reader on public.beta_share_readers (reader_id);

-- The beta target of a sharing request now exists; one request per beta share.
alter table public.sharing_requests
  add constraint sharing_requests_beta_share_id_fkey foreign key (beta_share_id) references public.beta_shares (id),
  add constraint sharing_requests_beta_share_id_key unique (beta_share_id);

alter table public.beta_shares enable row level security;
alter table public.beta_share_readers enable row level security;
revoke all on public.beta_shares, public.beta_share_readers from anon, authenticated;
grant select (id, work_id, version_id, page_ranges, created_at, activated_at) on public.beta_shares to authenticated;
grant select on public.beta_share_readers to authenticated;

-- Owner of the work, or an invited reader of an active share who is not blocked with the author.
create function public.can_view_beta_share(share_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and exists (
    select 1 from public.beta_shares b join public.works w on w.id = b.work_id
    where b.id = can_view_beta_share.share_id and (w.owner_id = auth.uid() or (
      b.activated_at is not null and not public.is_blocked(auth.uid(), w.owner_id) and exists (
        select 1 from public.beta_share_readers r where r.share_id = b.id and r.reader_id = auth.uid())))));
$$;
create policy beta_shares_select on public.beta_shares for select to authenticated using (public.can_view_beta_share(id));
create policy beta_share_readers_select on public.beta_share_readers for select to authenticated using (
  public.can_view_beta_share(share_id) and (reader_id = auth.uid() or exists (
    select 1 from public.beta_shares b join public.works w on w.id = b.work_id where b.id = share_id and w.owner_id = auth.uid())));

-- Active submissions of the work whose accepted policy requires approving page selections and that have
-- not approved this share's request.
create function public.beta_missing_approvals(share_id uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select count(*) from public.beta_shares b join public.works w on w.id = b.work_id
  join public.submissions s on s.work_id = b.work_id
  where b.id = beta_missing_approvals.share_id and s.publisher_id <> w.owner_id
    and s.status in ('submitted', 'in_review', 'on_hold', 'selected')
    and s.accepted_policy ->> 'sharing_policy' = 'synopsis_and_excerpt_approval'
    and not exists (
      select 1 from public.sharing_requests q join public.sharing_decisions d on d.request_id = q.id
      where q.beta_share_id = b.id and d.submission_id = s.id and d.decision = 'approved');
$$;

-- Activates a share once its pages exist and nothing is missing, and sends each invitation once.
create function public.activate_beta_share(share_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.beta_shares; reader uuid;
begin
  select * into b from public.beta_shares where id = activate_beta_share.share_id for update;
  if b.id is null or b.activated_at is not null or b.derived_path is null or public.beta_missing_approvals(b.id) > 0 then return; end if;
  update public.beta_shares set activated_at = now() where id = b.id;
  for reader in select r.reader_id from public.beta_share_readers r where r.share_id = b.id and r.status = 'invited' loop
    perform public.enqueue_event('beta_shared', b.id, 'beta_shared:' || b.id || ':' || reader, array[reader], '{in_app}');
  end loop;
end;
$$;

create function public.create_beta_share(work_id uuid, version_id uuid, page_ranges int4multirange, reader_ids uuid[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare sid uuid; rid uuid; pages integer; readers uuid[];
begin
  if auth.uid() is null or not exists (select 1 from public.works w where w.id = create_beta_share.work_id and w.owner_id = auth.uid()) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  perform 1 from public.works where id = create_beta_share.work_id for update;
  select mv.page_count into pages from public.manuscript_versions mv where mv.id = create_beta_share.version_id and mv.work_id = create_beta_share.work_id;
  if pages is null then raise exception 'invalid_version'; end if;
  if page_ranges is null or isempty(page_ranges) or lower_inf(page_ranges) or upper_inf(page_ranges)
     or lower(page_ranges) < 1 or upper(page_ranges) - 1 > pages then raise exception 'invalid_pages'; end if;
  select coalesce(array_agg(distinct x), '{}') into readers from unnest(reader_ids) x;
  if cardinality(readers) = 0 or exists (
    select 1 from unnest(readers) x left join public.accounts a on a.id = x
    where a.id is null or a.kind <> 'person' or x = auth.uid() or public.is_blocked(auth.uid(), x)) then
    raise exception 'invalid_readers';
  end if;
  insert into public.beta_shares (work_id, version_id, page_ranges)
    values (create_beta_share.work_id, create_beta_share.version_id, create_beta_share.page_ranges) returning id into sid;
  insert into public.beta_share_readers (share_id, reader_id) select sid, x from unnest(readers) x;
  -- The same approvals as an excerpt: every active submission whose accepted policy covers excerpts.
  insert into public.sharing_requests (requested_by, work_id, kind, beta_share_id)
    values (auth.uid(), create_beta_share.work_id, 'beta_pages', sid) returning id into rid;
  insert into public.sharing_decisions (request_id, submission_id, publisher_id)
    select rid, s.id, s.publisher_id from public.submissions s
    where s.work_id = create_beta_share.work_id and s.publisher_id <> auth.uid()
      and s.status in ('submitted', 'in_review', 'on_hold', 'selected')
      and s.accepted_policy ->> 'sharing_policy' = 'synopsis_and_excerpt_approval';
  return sid;
end;
$$;

-- Called by the gateway (service role) after it has generated the PDF with only the granted pages.
create function public.attach_beta_pages(share_id uuid, derived_path text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.beta_shares set derived_path = attach_beta_pages.derived_path
    where id = attach_beta_pages.share_id and beta_shares.derived_path is null;
  if not found then raise exception 'invalid_share'; end if;
  perform public.activate_beta_share(attach_beta_pages.share_id);
end;
$$;

create function public.respond_beta_invite(share_id uuid, accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.beta_share_readers; choice public.beta_invite_status;
begin
  select r0.* into r from public.beta_share_readers r0 join public.beta_shares b on b.id = r0.share_id join public.works w on w.id = b.work_id
    where r0.share_id = respond_beta_invite.share_id and r0.reader_id = auth.uid() and b.activated_at is not null
      and not public.is_blocked(auth.uid(), w.owner_id)
    for update of r0;
  if r.share_id is null or accept is null or r.status = 'revoked' then raise exception 'not_allowed' using errcode = '42501'; end if;
  choice := case when accept then 'accepted'::public.beta_invite_status else 'declined'::public.beta_invite_status end;
  if r.status = choice then return; end if;
  if r.status <> 'invited' then raise exception 'already_decided'; end if;
  update public.beta_share_readers set status = choice, responded_at = now()
    where beta_share_readers.share_id = r.share_id and reader_id = r.reader_id;
end;
$$;

-- Without reader_id, every reader of the share loses access.
create function public.revoke_beta_share(share_id uuid, reader_id uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.beta_shares b join public.works w on w.id = b.work_id
                 where b.id = revoke_beta_share.share_id and w.owner_id = auth.uid()) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if revoke_beta_share.reader_id is not null and not exists (select 1 from public.beta_share_readers r
     where r.share_id = revoke_beta_share.share_id and r.reader_id = revoke_beta_share.reader_id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update public.beta_share_readers r set status = 'revoked', revoked_at = now()
    where r.share_id = revoke_beta_share.share_id and r.status <> 'revoked'
      and (revoke_beta_share.reader_id is null or r.reader_id = revoke_beta_share.reader_id);
end;
$$;

-- The gateway's check for purpose beta_read: the author, an approving publication with an active
-- submission (to see the exact pages before deciding), or an accepted reader of an active share.
create function public.can_read_beta_share(share_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and exists (
    select 1 from public.beta_shares b join public.works w on w.id = b.work_id
    where b.id = can_read_beta_share.share_id and b.derived_path is not null and (
      w.owner_id = auth.uid()
      or exists (select 1 from public.sharing_requests q join public.sharing_decisions d on d.request_id = q.id
                 join public.submissions s on s.id = d.submission_id
                 where q.beta_share_id = b.id and d.publisher_id = auth.uid() and s.status in ('submitted', 'in_review', 'on_hold', 'selected'))
      or (b.activated_at is not null and not public.is_blocked(auth.uid(), w.owner_id) and exists (
            select 1 from public.beta_share_readers r where r.share_id = b.id and r.reader_id = auth.uid() and r.status = 'accepted'))));
$$;

create function public.beta_page_list(page_ranges int4multirange) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_array(lower(r), upper(r) - 1) order by lower(r)), '[]'::jsonb) from unnest(page_ranges) r;
$$;

-- S-58: versions, the publications whose approval applies, people to invite and every share's state.
create function public.beta_workspace(work_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null or not exists (select 1 from public.works w where w.id = beta_workspace.work_id and w.owner_id = uid) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'versions', (select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'label', v.label, 'pages', v.page_count, 'uploadedAt', v.uploaded_at) order by v.uploaded_at desc), '[]'::jsonb)
      from public.manuscript_versions v where v.work_id = beta_workspace.work_id),
    'restrictions', (select coalesce(jsonb_agg(jsonb_build_object('publisher', p.name, 'status', s.status)), '[]'::jsonb)
      from public.submissions s join public.publishers p on p.id = s.publisher_id
      where s.work_id = beta_workspace.work_id and s.status in ('submitted', 'in_review', 'on_hold', 'selected')
        and s.accepted_policy ->> 'sharing_policy' = 'synopsis_and_excerpt_approval'),
    -- People the author follows or who follow the author; never publications or blocked accounts.
    'candidates', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', public.account_name(x.id)) order by public.account_name(x.id)), '[]'::jsonb)
      from (select f.follower_id id from public.follows f where f.followed_id = uid
            union select f.followed_id from public.follows f where f.follower_id = uid) x
      join public.accounts a on a.id = x.id
      where a.kind = 'person' and x.id <> uid and not public.is_blocked(uid, x.id)),
    'shares', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', b.id, 'versionId', b.version_id, 'versionLabel', v.label, 'pageRanges', public.beta_page_list(b.page_ranges),
        'createdAt', b.created_at, 'active', b.activated_at is not null, 'ready', b.derived_path is not null,
        'approvals', (select coalesce(jsonb_agg(jsonb_build_object('publisher', p.name, 'decision', d.decision, 'status', s.status)), '[]'::jsonb)
          from public.sharing_requests q join public.sharing_decisions d on d.request_id = q.id
          join public.publishers p on p.id = d.publisher_id join public.submissions s on s.id = d.submission_id where q.beta_share_id = b.id),
        'readers', (select coalesce(jsonb_agg(jsonb_build_object('id', r.reader_id, 'name', public.account_name(r.reader_id), 'status', r.status,
            'respondedAt', r.responded_at, 'revokedAt', r.revoked_at) order by r.created_at, r.reader_id), '[]'::jsonb)
          from public.beta_share_readers r where r.share_id = b.id)
      ) order by b.created_at desc), '[]'::jsonb)
      from public.beta_shares b join public.manuscript_versions v on v.id = b.version_id where b.work_id = beta_workspace.work_id));
end;
$$;

-- S-59: the caller's invitations to active shares, newest first.
create function public.beta_invitations() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('shareId', b.id, 'title', w.title, 'authorId', w.owner_id, 'author', public.account_name(w.owner_id),
      'pageRanges', public.beta_page_list(b.page_ranges), 'status', r.status, 'invitedAt', b.activated_at) order by b.activated_at desc), '[]'::jsonb)
  from public.beta_share_readers r join public.beta_shares b on b.id = r.share_id join public.works w on w.id = b.work_id
  where r.reader_id = auth.uid() and b.activated_at is not null and not public.is_blocked(auth.uid(), w.owner_id);
$$;

-- Beta requests a publication must decide, through its own submissions only.
create function public.beta_approval_requests() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('requestId', q.id, 'shareId', b.id, 'submissionId', d.submission_id, 'workId', w.id, 'title', w.title,
      'author', public.account_name(w.owner_id), 'versionLabel', v.label, 'pageRanges', public.beta_page_list(b.page_ranges),
      'decision', d.decision, 'status', s.status, 'ready', b.derived_path is not null) order by q.created_at desc), '[]'::jsonb)
  from public.sharing_decisions d join public.sharing_requests q on q.id = d.request_id join public.beta_shares b on b.id = q.beta_share_id
  join public.works w on w.id = b.work_id join public.manuscript_versions v on v.id = b.version_id join public.submissions s on s.id = d.submission_id
  where d.publisher_id = auth.uid();
$$;

-- Approvals and ended submissions can complete a pending share without redefining their functions.
create function public.beta_after_decision() returns trigger
language plpgsql security definer set search_path = '' as $$
declare sid uuid;
begin
  select beta_share_id into sid from public.sharing_requests where id = new.request_id;
  if sid is not null and new.decision = 'approved' then perform public.activate_beta_share(sid); end if;
  return null;
end;
$$;
create trigger beta_after_decision after update of decision on public.sharing_decisions
  for each row execute function public.beta_after_decision();

create function public.beta_after_submission_end() returns trigger
language plpgsql security definer set search_path = '' as $$
declare sid uuid;
begin
  if new.status in ('withdrawn', 'rejected') and old.status is distinct from new.status then
    for sid in select b.id from public.beta_shares b where b.work_id = new.work_id and b.activated_at is null loop
      perform public.activate_beta_share(sid);
    end loop;
  end if;
  return null;
end;
$$;
create trigger beta_after_submission_end after update of status on public.submissions
  for each row execute function public.beta_after_submission_end();

revoke all on function public.can_view_beta_share(uuid), public.beta_missing_approvals(uuid), public.activate_beta_share(uuid),
  public.attach_beta_pages(uuid, text), public.beta_after_decision(), public.beta_after_submission_end(),
  public.create_beta_share(uuid, uuid, int4multirange, uuid[]), public.respond_beta_invite(uuid, boolean), public.revoke_beta_share(uuid, uuid),
  public.can_read_beta_share(uuid), public.beta_page_list(int4multirange), public.beta_workspace(uuid), public.beta_invitations(),
  public.beta_approval_requests() from public, anon, authenticated;
grant execute on function public.can_view_beta_share(uuid), public.create_beta_share(uuid, uuid, int4multirange, uuid[]),
  public.respond_beta_invite(uuid, boolean), public.revoke_beta_share(uuid, uuid), public.can_read_beta_share(uuid),
  public.beta_page_list(int4multirange), public.beta_workspace(uuid), public.beta_invitations(), public.beta_approval_requests() to authenticated;
grant execute on function public.attach_beta_pages(uuid, text) to service_role;
