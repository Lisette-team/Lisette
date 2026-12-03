-- A content row carries work_id, so do not expose it when that work is private.
drop policy contents_select on public.contents;
create policy contents_select on public.contents for select to authenticated
using (public.can_view_content(id) and (work_id is null or exists
  (select 1 from public.works w where w.id=work_id and (w.visibility='public' or w.owner_id=auth.uid()))));
