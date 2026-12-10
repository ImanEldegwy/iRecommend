-- Provider requests (Iman, 2026-12-10): a provider who is listed on Lamma can ask, without an account, to correct
-- their details, be removed, or dispute a review. Platform admins see the requests, confirm by calling the
-- listed number, and can hide the provider everywhere in one step while they check.
-- Apply live after the code is merged and deployed.

-- ---------------------------------------------------------------------------
-- Hidden recommendations: invisible to members in every list, page and star count.
-- ---------------------------------------------------------------------------
alter table public.workers add column if not exists hidden_at timestamptz;

drop policy if exists workers_select on public.workers;
create policy workers_select on public.workers for select
  using (community_id = public.current_community() and hidden_at is null);

-- Same view as 20261205090000_communities.sql, but hidden recommendations are left out.
create or replace view public.worker_trade_stats as
with live as (
  select r.*,
         case when r.job_date < current_date - interval '2 years' then 0.5 else 1.0 end as w
  from public.reviews r
  join public.workers wk on wk.id = r.worker_id and wk.merged_into is null and wk.hidden_at is null
  where r.status = 'visible' and r.community_id = public.current_community()
),
per_author as (
  select worker_id, trade_id, author_id,
         sum(rating_overall * w) / sum(w) as overall,
         sum(rating_quality * w) / nullif(sum(w) filter (where rating_quality is not null), 0) as quality,
         sum(rating_price * w) / nullif(sum(w) filter (where rating_price is not null), 0) as price,
         sum(rating_punctuality * w) / nullif(sum(w) filter (where rating_punctuality is not null), 0) as punctuality,
         sum(rating_cleanliness * w) / nullif(sum(w) filter (where rating_cleanliness is not null), 0) as cleanliness,
         (array_agg(would_hire_again order by job_date desc, created_at desc))[1] as hire_again
  from live
  group by worker_id, trade_id, author_id
),
price_mode as (
  select distinct on (worker_id, trade_id) worker_id, trade_id, price_level
  from live
  group by worker_id, trade_id, price_level
  order by worker_id, trade_id, count(distinct author_id) desc,
           case price_level when 'mid' then 0 when 'budget' then 1 else 2 end
),
amounts as (
  select worker_id, trade_id,
         count(amount_egp) as amount_count,
         percentile_cont(0.5) within group (order by amount_egp) as median_amount
  from live where amount_egp is not null
  group by worker_id, trade_id
),
review_counts as (
  select worker_id, trade_id, count(*) as review_count, max(job_date) as last_job_date
  from live group by worker_id, trade_id
)
select
  wt.worker_id,
  wt.trade_id,
  wk.name as worker_name,
  wk.phone as worker_phone,
  coalesce(count(pa.author_id), 0)::int as reviewer_count,
  coalesce(max(rc.review_count), 0)::int as review_count,
  round(avg(pa.overall)::numeric, 2) as overall,
  round(avg(pa.quality)::numeric, 2) as quality,
  round(avg(pa.price)::numeric, 2) as price,
  round(avg(pa.punctuality)::numeric, 2) as punctuality,
  round(avg(pa.cleanliness)::numeric, 2) as cleanliness,
  round(100.0 * count(*) filter (where pa.hire_again) / nullif(count(pa.author_id), 0))::int as hire_again_pct,
  max(pm.price_level) as price_level,
  case when max(am.amount_count) >= 3 then round(max(am.median_amount)::numeric, -2) end as typical_amount_egp,
  max(rc.last_job_date) as last_job_date,
  wk.created_at as worker_created_at
from public.worker_trades wt
join public.workers wk on wk.id = wt.worker_id and wk.merged_into is null and wk.hidden_at is null
left join per_author pa on pa.worker_id = wt.worker_id and pa.trade_id = wt.trade_id
left join price_mode pm on pm.worker_id = wt.worker_id and pm.trade_id = wt.trade_id
left join amounts am on am.worker_id = wt.worker_id and am.trade_id = wt.trade_id
left join review_counts rc on rc.worker_id = wt.worker_id and rc.trade_id = wt.trade_id
where wk.community_id = public.current_community()
group by wt.worker_id, wt.trade_id, wk.name, wk.phone, wk.created_at;

-- Other communities' stars and counts leave hidden recommendations out too.
create or replace function public.provider_listings_elsewhere(p_provider_id uuid)
returns table (worker_id uuid, community_id uuid)
language sql stable security definer set search_path = public as $$
  select w.id, w.community_id
  from public.workers w
  join public.communities c on c.id = w.community_id and c.status = 'active' and c.share_ratings
  where w.provider_id = p_provider_id and w.link_provider and w.merged_into is null and w.hidden_at is null
    and w.community_id <> public.current_community()
    and exists (select 1 from public.communities oc where oc.id = public.current_community() and oc.share_ratings);
$$;
revoke execute on function public.provider_listings_elsewhere(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Requests from providers. No member can read them; only platform admins, through the functions below.
-- ---------------------------------------------------------------------------
create table if not exists public.provider_requests (
  id uuid primary key default gen_random_uuid(),
  phone text not null check (phone ~ '^\+20[0-9]{8,10}$'),
  provider_id uuid references public.providers (id) on delete set null,
  kind text not null check (kind in ('correct', 'remove', 'review')),
  name text not null check (char_length(name) between 2 and 100),
  message text not null default '' check (char_length(message) <= 1000),
  status text not null default 'open' check (status in ('open', 'done', 'rejected')),
  admin_note text check (char_length(admin_note) <= 500),
  handled_by uuid references public.profiles (id) on delete set null,
  handled_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists provider_requests_open_idx on public.provider_requests (created_at desc) where status = 'open';
alter table public.provider_requests enable row level security;
-- No policies: the table is reached only through the security definer functions.

-- Anyone, signed in or not, can send a request. The answer is the same whether or not the number is listed,
-- so the form can't be used to find out who is on Lamma. Limits: 3 a day per number, 200 a day in all.
create or replace function public.submit_provider_request(p_phone text, p_name text, p_kind text, p_message text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_phone text := public.normalize_phone(p_phone);
  v_name text := btrim(coalesce(p_name, ''));
  v_msg text := btrim(coalesce(p_message, ''));
begin
  if v_phone is null then raise exception 'invalid_phone'; end if;
  if char_length(v_name) < 2 or char_length(v_name) > 100 then raise exception 'invalid_name'; end if;
  if p_kind not in ('correct', 'remove', 'review') then raise exception 'invalid_kind'; end if;
  if char_length(v_msg) > 1000 then raise exception 'message_too_long'; end if;
  if (select count(*) from public.provider_requests where phone = v_phone and created_at > now() - interval '1 day') >= 3
     or (select count(*) from public.provider_requests where created_at > now() - interval '1 day') >= 200 then
    raise exception 'too_many_requests';
  end if;
  insert into public.provider_requests (phone, provider_id, kind, name, message)
  values (v_phone, (select provider_id from public.provider_phones where phone = v_phone), p_kind, v_name, v_msg);
end;
$$;

-- Platform admins: open requests first, each with where the number is listed.
create or replace function public.list_provider_requests()
returns table (
  id uuid, phone text, kind text, name text, message text, status text, admin_note text,
  created_at timestamptz, handled_at timestamptz, provider_id uuid, hidden boolean,
  listings jsonb
)
language sql stable security definer set search_path = public as $$
  select r.id, r.phone, r.kind, r.name, r.message, r.status, r.admin_note, r.created_at, r.handled_at, r.provider_id,
         coalesce(bool_or(w.hidden_at is not null), false),
         coalesce(jsonb_agg(jsonb_build_object(
           'worker_id', w.id, 'worker_name', w.name, 'community', c.name, 'hidden', w.hidden_at is not null,
           'reviews', (select count(*) from public.reviews rv where rv.worker_id = w.id and rv.status = 'visible')
         ) order by c.name) filter (where w.id is not null), '[]'::jsonb)
  from public.provider_requests r
  left join public.workers w
    on w.merged_into is null
   and (w.provider_id = r.provider_id or public.normalize_phone(w.phone) = r.phone)
  left join public.communities c on c.id = w.community_id
  where public.is_platform_admin()
    and (r.status = 'open' or r.created_at > now() - interval '30 days')
  group by r.id
  order by (r.status = 'open') desc, r.created_at desc
  limit 100;
$$;

-- Hide (or show again) every listing of the request's number, in every community.
create or replace function public.set_provider_hidden(p_request_id uuid, p_hidden boolean)
returns int language plpgsql security definer set search_path = public as $$
declare
  v_req public.provider_requests;
  v_count int;
begin
  if not public.is_platform_admin() then raise exception 'Only platform admins can do this'; end if;
  select * into v_req from public.provider_requests where id = p_request_id;
  if not found then raise exception 'Request not found'; end if;
  update public.workers w
     set hidden_at = case when p_hidden then coalesce(w.hidden_at, now()) end
   where w.merged_into is null
     and (w.provider_id = v_req.provider_id or public.normalize_phone(w.phone) = v_req.phone);
  get diagnostics v_count = row_count;
  insert into public.audit_log (actor_id, action, target_table, target_id, details)
  values (auth.uid(), case when p_hidden then 'hide_provider' else 'show_provider' end, 'provider_requests',
          p_request_id::text, jsonb_build_object('listings', v_count));
  return v_count;
end;
$$;

create or replace function public.decide_provider_request(p_request_id uuid, p_status text, p_note text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'Only platform admins can do this'; end if;
  if p_status not in ('open', 'done', 'rejected') then raise exception 'invalid_status'; end if;
  update public.provider_requests
     set status = p_status,
         admin_note = nullif(btrim(coalesce(p_note, '')), ''),
         handled_by = case when p_status = 'open' then null else auth.uid() end,
         handled_at = case when p_status = 'open' then null else now() end
   where id = p_request_id;
  if not found then raise exception 'Request not found'; end if;
  insert into public.audit_log (actor_id, action, target_table, target_id, details)
  values (auth.uid(), 'provider_request_' || p_status, 'provider_requests', p_request_id::text, null);
end;
$$;

revoke all on public.provider_requests from public, anon, authenticated;
revoke execute on function public.submit_provider_request(text, text, text, text) from public;
revoke execute on function public.list_provider_requests() from public, anon;
revoke execute on function public.set_provider_hidden(uuid, boolean) from public, anon;
revoke execute on function public.decide_provider_request(uuid, text, text) from public, anon;
grant execute on function public.submit_provider_request(text, text, text, text) to anon, authenticated;
grant execute on function public.list_provider_requests() to authenticated;
grant execute on function public.set_provider_hidden(uuid, boolean) to authenticated;
grant execute on function public.decide_provider_request(uuid, text, text) to authenticated;

notify pgrst, 'reload schema';
