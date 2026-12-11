-- Publisher banner (2026-12-03). A publication's profile opens with a wide banner image, in the editorial
-- layout. It is an image in the publication's own folder of public-media (checked here, so a banner can only
-- point at the publication's own upload); null means none, and the chosen backdrop fills the banner instead.
alter table public.publishers add column banner_path text
  check (banner_path like (id::text || '/%'));

-- Publishers are granted by column, for select as well as update.
grant update (banner_path), select (banner_path) on public.publishers to authenticated;
