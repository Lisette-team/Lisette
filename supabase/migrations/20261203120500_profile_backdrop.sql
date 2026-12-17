-- Profile backdrop (2026-12-03). Every account, whether reader, writer or publication, may pick one of the
-- drawn backdrops that sit behind the top of its profile page. The keys are the drawings in the app
-- (src/features/profiles/backdrops.ts); null means none. It is public with the rest of the profile row,
-- and the owner edits it like the other ordinary fields.
alter table public.profiles add column backdrop text
  check (backdrop in ('stars', 'books', 'leaves', 'waves', 'pages', 'endpaper'));
grant update (backdrop) on public.profiles to authenticated;
