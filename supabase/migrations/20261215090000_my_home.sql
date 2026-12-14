-- My communities (/my): a personal home that sums up every community the person belongs to
-- and searches recommendations across all of them.
--
-- Everything else in the app reads only the open community (current_community()). These functions are the
-- one place that reads across communities, and only those where the caller is a verified member of an active
-- community. They are read-only. Hidden and merged recommendations, and reviews that aren't approved, stay out.

-- Communities the caller can use right now.
create or replace function public.my_verified_communities()
returns setof uuid language sql stable security definer set search_path = public as $$
  select m.community_id
  from public.memberships m
  join public.communities c on c.id = m.community_id and c.status = 'active'
  where m.user_id = auth.uid() and m.status = 'verified';
$$;

-- One row per community: who they are there and what's new this week.
create or replace function public.my_home_summary()
returns table (
  id uuid, name text, city text, kind text, theme text, role text, is_current boolean,
  members int, new_members int, new_questions int, unanswered int,
  upcoming_events int, active_campaigns int, new_listings int,
  recommendations int, new_recommendations int, pending int
) language sql stable security definer set search_path = public as $$
  with mine as (
    select c.id, c.name, c.city, c.kind, c.theme, m.role, m.created_at as joined_at
    from public.memberships m
    join public.communities c on c.id = m.community_id and c.status = 'active'
    where m.user_id = auth.uid() and m.status = 'verified'
  )
  select
    x.id, x.name, x.city, x.kind, x.theme, x.role,
    x.id is not distinct from public.current_community(),
    (select count(*) from public.memberships m where m.community_id = x.id and m.status = 'verified')::int,
    (select count(*) from public.memberships m where m.community_id = x.id and m.status = 'verified'
       and m.created_at >= now() - interval '7 days')::int,
    (select count(*) from public.questions q where q.community_id = x.id and q.status = 'visible'
       and q.created_at >= now() - interval '7 days')::int,
    (select count(*) from public.questions q where q.community_id = x.id and q.status = 'visible'
       and q.created_at >= now() - interval '14 days'
       and not exists (select 1 from public.answers a where a.question_id = q.id and a.status = 'visible'))::int,
    (select count(*) from public.events e where e.community_id = x.id and e.kind = 'event' and e.status = 'visible'
       and coalesce(e.ends_at, e.starts_at + interval '3 hours') >= now())::int,
    (select count(*) from public.events e where e.community_id = x.id and e.kind = 'campaign' and e.status = 'visible'
       and (e.ends_at is null or e.ends_at >= now()))::int,
    (select count(*) from public.listings l where l.community_id = x.id and l.status in ('available', 'reserved')
       and l.created_at >= now() - interval '7 days')::int,
    (select count(*) from public.workers w where w.community_id = x.id and w.merged_into is null and w.hidden_at is null)::int,
    (select count(*) from public.workers w where w.community_id = x.id and w.merged_into is null and w.hidden_at is null
       and w.created_at >= now() - interval '7 days')::int,
    -- Waiting for a leader: only leaders get a number.
    case when x.role = 'leader' then (
      (select count(*) from public.memberships m where m.community_id = x.id and m.status = 'pending')
      + (select count(*) from public.reviews r where r.community_id = x.id and r.status = 'pending')
      + (select count(*) from public.events e where e.community_id = x.id and e.status = 'pending')
    )::int end
  from mine x
  order by (x.id is not distinct from public.current_community()) desc, x.joined_at;
$$;

-- Events coming up in all the caller's communities, soonest first (events that ended drop off, as on /events).
create or replace function public.my_upcoming_events(p_limit int default 6)
returns table (id uuid, community_id uuid, community_name text, title text, starts_at timestamptz,
               ends_at timestamptz, location text)
language sql stable security definer set search_path = public as $$
  select e.id, e.community_id, c.name, e.title, e.starts_at, e.ends_at, e.location
  from public.events e
  join public.communities c on c.id = e.community_id
  where e.community_id in (select public.my_verified_communities())
    and e.kind = 'event' and e.status = 'visible'
    and coalesce(e.ends_at, e.starts_at + interval '3 hours') >= now()
  order by e.starts_at
  limit least(greatest(coalesce(p_limit, 6), 1), 20);
$$;

-- Recommendations in all the caller's communities that match a name, a phone number or services.
-- p_query is matched on the name (Arabic spelling differences ignored) and, when it has 4+ digits, the phone.
-- p_trade_ids: services the words point to (the app works these out, as on /workers).
-- Stars use approved reviews from that community only, averaged per reviewer, like worker_trade_stats.
create or replace function public.search_my_communities(p_query text, p_trade_ids int[] default '{}')
returns table (worker_id uuid, community_id uuid, community_name text, provider_id uuid, name text,
               trade_ids int[], reviewer_count int, review_count int, overall numeric, hire_again_pct int,
               last_job_date date)
language sql stable security definer set search_path = public as $$
  with q as (
    select public.normalize_name(left(coalesce(p_query, ''), 50)) as name,
           regexp_replace(regexp_replace(coalesce(p_query, ''), '\D', '', 'g'), '^0', '') as digits
  ),
  hits as (
    select w.id, w.community_id, w.provider_id, w.name
    from public.workers w, q
    where w.community_id in (select public.my_verified_communities())
      and w.merged_into is null and w.hidden_at is null
      and (
        (length(q.name) >= 2 and public.normalize_name(w.name) like '%' || q.name || '%')
        or (length(q.digits) >= 4 and (
              w.phone like '%' || q.digits || '%'
              or exists (select 1 from public.provider_phones pp
                         where pp.provider_id = w.provider_id and pp.phone like '%' || q.digits || '%')))
        or exists (select 1 from public.worker_trades wt
                   where wt.worker_id = w.id and wt.trade_id = any (coalesce(p_trade_ids, '{}')))
      )
    limit 200
  ),
  per_author as (
    select r.worker_id, r.author_id,
           avg(r.rating_overall) as overall,
           (array_agg(r.would_hire_again order by r.job_date desc, r.created_at desc))[1] as hire_again
    from public.reviews r
    join hits h on h.id = r.worker_id and r.community_id = h.community_id
    where r.status = 'visible'
    group by r.worker_id, r.author_id
  ),
  stats as (
    select pa.worker_id, count(*)::int as reviewer_count,
           round(avg(pa.overall)::numeric, 2) as overall,
           round(100.0 * count(*) filter (where pa.hire_again) / count(*))::int as hire_again_pct
    from per_author pa group by pa.worker_id
  ),
  counts as (
    select r.worker_id, count(*)::int as review_count, max(r.job_date) as last_job_date
    from public.reviews r join hits h on h.id = r.worker_id and r.community_id = h.community_id
    where r.status = 'visible' group by r.worker_id
  )
  select h.id, h.community_id, c.name, h.provider_id, h.name,
         coalesce((select array_agg(wt.trade_id order by wt.trade_id) from public.worker_trades wt where wt.worker_id = h.id), '{}'),
         coalesce(s.reviewer_count, 0), coalesce(n.review_count, 0), s.overall, s.hire_again_pct, n.last_job_date
  from hits h
  join public.communities c on c.id = h.community_id
  left join stats s on s.worker_id = h.id
  left join counts n on n.worker_id = h.id
  order by coalesce(s.reviewer_count, 0) desc, s.overall desc nulls last, h.name;
$$;

revoke execute on function public.my_verified_communities() from anon, public;
revoke execute on function public.my_home_summary() from anon, public;
revoke execute on function public.my_upcoming_events(int) from anon, public;
revoke execute on function public.search_my_communities(text, int[]) from anon, public;
grant execute on function public.my_verified_communities() to authenticated;
grant execute on function public.my_home_summary() to authenticated;
grant execute on function public.my_upcoming_events(int) to authenticated;
grant execute on function public.search_my_communities(text, int[]) to authenticated;

notify pgrst, 'reload schema';
