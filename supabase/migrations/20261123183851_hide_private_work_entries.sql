drop policy library_entries_select on public.library_entries;
create policy library_entries_select on public.library_entries for select to authenticated
using (user_id=auth.uid() or (is_public and not public.is_blocked_with(user_id)
  and exists(select 1 from public.works w where w.id=work_id and w.visibility='public')));
