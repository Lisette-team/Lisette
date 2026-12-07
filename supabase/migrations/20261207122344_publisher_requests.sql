-- G2: S-90, the pending publisher requests. The admins table is closed to clients and the login email
-- lives in auth.users, so both are read here. Approving and rejecting stay in approve_publisher /
-- reject_publisher. Admins only: anyone else gets 42501, which the app reads as "not an admin".
create function public.publisher_requests()
returns table (id uuid, name text, kind public.publisher_kind, website text, email text,
  email_confirmed boolean, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.admins a where a.user_id = auth.uid()) then
    raise exception 'admins only' using errcode = '42501';
  end if;
  return query
    select p.id, p.name, p.kind, p.website, u.email::text, u.email_confirmed_at is not null, p.created_at
    from public.publishers p
    join auth.users u on u.id = p.id
    where p.approval_status = 'pending'
    order by p.created_at, p.id;
end;
$$;
revoke execute on function public.publisher_requests() from public, anon;
grant execute on function public.publisher_requests() to authenticated;
