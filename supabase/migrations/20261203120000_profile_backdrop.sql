-- Profile backdrop (2026-12-03). Every account, whether reader, writer or publication, may pick one of the
-- drawn backdrops that sit behind the top of its profile page. The keys are the drawings in the app
-- (src/features/profiles/backdrops.ts); null means none. A person's lives on profiles and a publication's
-- on publishers (a publication has no profiles row). It is public with the rest of the row, and the owner
-- edits it like the other ordinary fields.
alter table public.profiles add column backdrop text
  check (backdrop in ('stars', 'books', 'leaves', 'waves', 'pages', 'endpaper'));
alter table public.publishers add column backdrop text
  check (backdrop in ('stars', 'books', 'leaves', 'waves', 'pages', 'endpaper'));

grant update (backdrop) on public.profiles to authenticated;
-- Publishers are granted by column, for select as well as update.
grant update (backdrop), select (backdrop) on public.publishers to authenticated;
