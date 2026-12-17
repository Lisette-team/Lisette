-- Existing calls keep their original requirements. No backfill is needed.
alter table public.calls add column announcement jsonb
  check (announcement is null or (jsonb_typeof(announcement) = 'object'
    and announcement ? 'kind' and announcement->>'kind' in ('call','contest')));

create function public.save_announcement(call_id uuid, title text, description text, opens_at timestamptz,
  closes_at timestamptz, accepted_languages text[], req_full_manuscript boolean, req_synopsis boolean,
  req_sample boolean, req_genre boolean, req_author_intro boolean, genre_ids uuid[], announcement jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare saved uuid;
begin
  saved := public.save_call(call_id,title,description,opens_at,closes_at,accepted_languages,
    req_full_manuscript,req_synopsis,req_sample,req_genre,req_author_intro,genre_ids);
  update public.calls c set announcement = save_announcement.announcement where c.id = saved;
  return saved;
end;
$$;
revoke all on function public.save_announcement from public, anon;
grant execute on function public.save_announcement to authenticated;

create or replace view public.open_calls with (security_invoker = true) as
select c.id, c.publisher_id, p.name as publisher_name, p.kind as publisher_kind, p.sharing_policy,
  c.title, c.description, c.opens_at, c.closes_at, c.accepted_languages,
  c.req_full_manuscript, c.req_synopsis, c.req_sample, c.req_genre, c.req_author_intro,
  coalesce((select array_agg(cg.genre_id) from public.call_genres cg where cg.call_id = c.id), '{}') as genre_ids, c.announcement
from public.calls c
join public.publishers p on p.id = c.publisher_id
where public.call_is_open(c);

