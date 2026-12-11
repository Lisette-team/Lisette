-- 04.2: book page; every lookup is scoped to the signed-in viewer.
create or replace function public.get_work_connections(work_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
 select jsonb_build_object(
  'work', jsonb_build_object('id',w.id,'title',w.title,'description',w.description,'authorNames',w.author_names,
    'publisherName',w.publisher_name,'isPublished',w.is_published,'visibility',w.visibility,'coverPath',w.cover_path,
    'isOwner',coalesce(w.owner_id=auth.uid(),false), 'entry',(select jsonb_build_object('shelf',l.shelf,'isPublic',l.is_public)
       from public.library_entries l where l.work_id=w.id and l.user_id=auth.uid())),
  'authors', coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',coalesce(p.pen_name,p.display_name),'avatarPath',p.avatar_path) order by p.display_name)
    from public.work_authors wa join public.profiles p on p.id=wa.author_id
    where wa.work_id=w.id and wa.status='confirmed' and not public.is_blocked(auth.uid(),p.id)), '[]'::jsonb),
  'publishers',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'logoPath',p.logo_path) order by p.name)
    from public.work_publishers wp join public.publishers p on p.id=wp.publisher_id
    where wp.work_id=w.id and wp.status='confirmed' and p.approval_status='approved' and not public.is_blocked(auth.uid(),p.id)), '[]'::jsonb),
  'events','[]'::jsonb,
  'excerpts',coalesce((select jsonb_agg(x.card order by x.created_at desc,x.id desc) from
    (select c.id,c.created_at,public.post_card(c.id) card from public.contents c join public.excerpts e on e.content_id=c.id
     where c.work_id=w.id and e.audience='public' and e.published_version_id is not null and public.can_view_content(c.id)
     order by c.created_at desc,c.id desc limit 20) x),'[]'::jsonb),
  'posts',coalesce((select jsonb_agg(x.card order by x.created_at desc,x.id desc) from
    (select c.id,c.created_at,public.post_card(c.id) card from public.contents c
     where c.work_id=w.id and c.kind='post' and public.can_view_content(c.id)
     order by c.created_at desc,c.id desc limit 20) x),'[]'::jsonb))
 from public.works w where auth.uid() is not null and w.id=get_work_connections.work_id
   and (w.visibility='public' or w.owner_id=auth.uid());
$$;

