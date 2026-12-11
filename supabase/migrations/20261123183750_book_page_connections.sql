-- 04.2: book page; every lookup is scoped to the signed-in viewer.
create function public.get_work_connections(work_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
 select jsonb_build_object(
  'work', jsonb_build_object('id',w.id,'title',w.title,'description',w.description,'authorNames',w.author_names,
    'publisherName',w.publisher_name,'isPublished',w.is_published,'visibility',w.visibility,'coverPath',w.cover_path,
    'isOwner',w.owner_id=auth.uid(), 'entry',(select jsonb_build_object('shelf',l.shelf,'isPublic',l.is_public)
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

create function public.update_work_page(work_id uuid, description text) returns void
language plpgsql security definer set search_path = '' as $$
begin
 if not exists(select 1 from public.works w where w.id=update_work_page.work_id and w.owner_id=auth.uid()) then
  raise exception 'not allowed' using errcode='42501'; end if;
 if char_length(btrim(description))>2000 then raise exception 'description too long' using errcode='22001'; end if;
 update public.works w set description=nullif(btrim(update_work_page.description),'') where w.id=update_work_page.work_id;
end $$;

create function public.set_work_cover(work_id uuid, path text) returns void
language plpgsql security definer set search_path = '' as $$
begin
 if not exists(select 1 from public.works w where w.id=set_work_cover.work_id and w.owner_id=auth.uid()) then
  raise exception 'not allowed' using errcode='42501'; end if;
 if path is not null and (path not like auth.uid()::text || '/%' or not exists
  (select 1 from storage.objects o where o.bucket_id='public-media' and o.name=path)) then
  raise exception 'cover not found' using errcode='42501'; end if;
 update public.works w set cover_path=set_work_cover.path where w.id=set_work_cover.work_id;
end $$;

create function public.publisher_authors() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
 if not exists(select 1 from public.publishers p where p.id=auth.uid() and p.approval_status='approved') then
  raise exception 'approved publisher required' using errcode='42501'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',coalesce(p.pen_name,p.display_name),
   'avatarPath',p.avatar_path,'works',(select jsonb_agg(jsonb_build_object('id',w.id,'title',w.title,'coverPath',w.cover_path) order by w.title)
    from public.works w join public.work_authors wa on wa.work_id=w.id and wa.author_id=p.id and wa.status='confirmed'
    join public.work_publishers wp on wp.work_id=w.id and wp.publisher_id=auth.uid() and wp.status='confirmed'
    where w.visibility='public')) order by p.display_name)
  from public.profiles p where not public.is_blocked(auth.uid(),p.id) and exists
   (select 1 from public.work_authors wa join public.work_publishers wp on wp.work_id=wa.work_id
    join public.works w on w.id=wa.work_id where wa.author_id=p.id and wa.status='confirmed'
    and wp.publisher_id=auth.uid() and wp.status='confirmed' and w.visibility='public')),'[]'::jsonb);
end $$;
