create or replace function public.set_rating(work_id uuid, value smallint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_review_work(work_id) then raise exception 'not allowed' using errcode='42501'; end if;
  if value is not null and (value < 1 or value > 5) then raise exception 'invalid rating' using errcode='22023'; end if;
  if value is null then
    delete from public.ratings r where r.user_id=auth.uid() and r.work_id=set_rating.work_id;
  else
    insert into public.ratings(user_id,work_id,value) values (auth.uid(),set_rating.work_id,set_rating.value)
    on conflict on constraint ratings_pkey do update set value=excluded.value,updated_at=now();
  end if;
end;
$$;
create or replace function public.upsert_review(work_id uuid, body text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare review_id uuid; cleaned text := btrim(body);
begin
  if not public.can_review_work(work_id) then raise exception 'not allowed' using errcode='42501'; end if;
  if cleaned is null or char_length(cleaned) not between 1 and 5000 then raise exception 'invalid review' using errcode='22023'; end if;
  insert into public.reviews(user_id,work_id,body) values (auth.uid(),upsert_review.work_id,cleaned)
  on conflict on constraint reviews_user_id_work_id_key do update set body=excluded.body,updated_at=now()
  returning id into review_id;
  return review_id;
end;
$$;
