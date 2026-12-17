-- Some installations already received the publisher backdrop with the profile backdrop.
alter table public.publishers add column if not exists backdrop text
  check (backdrop in ('stars', 'books', 'leaves', 'waves', 'pages', 'endpaper'));
grant update (backdrop), select (backdrop) on public.publishers to authenticated;
