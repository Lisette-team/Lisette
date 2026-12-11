create table public.ratings (
  user_id uuid not null references public.profiles(id) on delete cascade,
  work_id uuid not null references public.works(id) on delete cascade,
  value smallint not null check (value between 1 and 5),
  updated_at timestamptz not null default now(),
  primary key (user_id, work_id)
);
create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  work_id uuid not null references public.works(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  hidden_at timestamptz,
  unique (user_id, work_id)
);
create index reviews_work_created_idx on public.reviews(work_id, created_at desc);
alter table public.ratings enable row level security;
alter table public.reviews enable row level security;
create policy ratings_select on public.ratings for select to authenticated using (user_id = auth.uid());
create policy reviews_select on public.reviews for select to authenticated using (
  hidden_at is null and not public.is_blocked_with(user_id)
  and exists (select 1 from public.works w where w.id=work_id and (w.visibility='public' or w.owner_id=auth.uid()))
);

create function public.can_review_work(work_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.works w
    join public.profiles p on p.id=auth.uid()
    join public.accounts a on a.id=p.id and a.suspended_at is null
    where w.id=can_review_work.work_id and w.visibility='public' and w.is_published
      and w.owner_id is distinct from auth.uid()
      and not exists (select 1 from public.work_authors wa where wa.work_id=w.id and wa.author_id=auth.uid() and wa.status='confirmed')
  );
$$;
create function public.set_rating(work_id uuid, value smallint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_review_work(work_id) then raise exception 'not allowed' using errcode='42501'; end if;
  if value is not null and (value < 1 or value > 5) then raise exception 'invalid rating' using errcode='22023'; end if;
  if value is null then
    delete from public.ratings r where r.user_id=auth.uid() and r.work_id=set_rating.work_id;
  else
    insert into public.ratings(user_id,work_id,value) values (auth.uid(),work_id,value)
    on conflict (user_id,work_id) do update set value=excluded.value,updated_at=now();
  end if;
end;
$$;
create function public.upsert_review(work_id uuid, body text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare review_id uuid; cleaned text := btrim(body);
begin
  if not public.can_review_work(work_id) then raise exception 'not allowed' using errcode='42501'; end if;
  if cleaned is null or char_length(cleaned) not between 1 and 5000 then raise exception 'invalid review' using errcode='22023'; end if;
  insert into public.reviews(user_id,work_id,body) values (auth.uid(),work_id,cleaned)
  on conflict (user_id,work_id) do update set body=excluded.body,updated_at=now()
  returning id into review_id;
  return review_id;
end;
$$;
create function public.delete_review(work_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not allowed' using errcode='42501'; end if;
  delete from public.reviews r where r.user_id=auth.uid() and r.work_id=delete_review.work_id;
end;
$$;
create function public.work_reviews(work_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
 select jsonb_build_object(
   'mine',jsonb_build_object(
     'rating',(select r.value from public.ratings r where r.work_id=w.id and r.user_id=auth.uid()),
     'review',(select jsonb_build_object('id',r.id,'body',r.body,'createdAt',r.created_at,'updatedAt',r.updated_at)
       from public.reviews r where r.work_id=w.id and r.user_id=auth.uid() and r.hidden_at is null),
     'canReview',public.can_review_work(w.id)),
   'reviews',coalesce((select jsonb_agg(x.card order by x.created_at desc,x.id desc) from (
     select r.id,r.created_at,jsonb_build_object('id',r.id,'body',r.body,'createdAt',r.created_at,'updatedAt',r.updated_at,
       'authorId',p.id,'authorName',coalesce(p.pen_name,p.display_name),'avatarPath',p.avatar_path,'rating',rating.value) card
     from public.reviews r join public.profiles p on p.id=r.user_id
     left join public.ratings rating on rating.user_id=r.user_id and rating.work_id=r.work_id
     where r.work_id=w.id and r.user_id<>auth.uid() and r.hidden_at is null and not public.is_blocked(auth.uid(),r.user_id)
     order by r.created_at desc,r.id desc limit 50
   ) x),'[]'::jsonb))
 from public.works w where w.id=work_reviews.work_id and auth.uid() is not null
   and (w.visibility='public' or w.owner_id=auth.uid());
$$;
revoke all on function public.can_review_work(uuid), public.set_rating(uuid,smallint), public.upsert_review(uuid,text), public.delete_review(uuid), public.work_reviews(uuid) from public, anon;
grant execute on function public.can_review_work(uuid), public.set_rating(uuid,smallint), public.upsert_review(uuid,text), public.delete_review(uuid), public.work_reviews(uuid) to authenticated;
