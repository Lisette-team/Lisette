create or replace function public.work_reviews(work_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
 select jsonb_build_object(
   'stats', (with totals as (
     select count(*)::int as n, round(avg(r.value), 1) as average
     from public.ratings r where r.work_id=w.id
   ), buckets as (
     select star, count(r.value)::int as n
     from generate_series(5, 1, -1) star
     left join public.ratings r on r.work_id=w.id and r.value=star
     group by star
   ), shares as (
     select b.star, floor(100.0*b.n/t.n)::int as whole,
       100.0*b.n/t.n - floor(100.0*b.n/t.n) as remainder, t.n, t.average
     from buckets b cross join totals t where t.n >= 5
   ), ranked as (
     select *, row_number() over (order by remainder desc, star desc) as rank,
       100 - sum(whole) over () as remaining
     from shares
   )
   select jsonb_build_object('average',max(average),'count',max(n),
     'distribution',jsonb_agg(whole + case when rank <= remaining then 1 else 0 end order by star desc))
   from ranked having count(*) > 0),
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
