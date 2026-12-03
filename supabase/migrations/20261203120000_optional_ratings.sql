-- Only the overall rating is required. Quality, fair price, on time and clean work are optional;
-- their averages ignore reviews that left them blank.

alter table public.reviews
  alter column rating_quality drop not null,
  alter column rating_price drop not null,
  alter column rating_punctuality drop not null,
  alter column rating_cleanliness drop not null;

create or replace view public.worker_trade_stats as
with live as (
  select r.*,
         case when r.job_date < current_date - interval '2 years' then 0.5 else 1.0 end as w
  from public.reviews r
  join public.workers wk on wk.id = r.worker_id and wk.merged_into is null
  where r.status = 'visible'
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
join public.workers wk on wk.id = wt.worker_id and wk.merged_into is null
left join per_author pa on pa.worker_id = wt.worker_id and pa.trade_id = wt.trade_id
left join price_mode pm on pm.worker_id = wt.worker_id and pm.trade_id = wt.trade_id
left join amounts am on am.worker_id = wt.worker_id and am.trade_id = wt.trade_id
left join review_counts rc on rc.worker_id = wt.worker_id and rc.trade_id = wt.trade_id
where public.is_verified()
group by wt.worker_id, wt.trade_id, wk.name, wk.phone, wk.created_at;

notify pgrst, 'reload schema';
