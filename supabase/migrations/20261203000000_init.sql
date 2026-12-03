-- iRecommend v1 schema
-- Owners sign in with Google, request verification for their unit, and an admin approves them.
-- Only verified owners (and admins) can read or write anything.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.units (
  id uuid primary key default gen_random_uuid(),
  building text not null,
  unit_number text not null,
  max_accounts int not null default 2,
  created_at timestamptz not null default now(),
  unique (building, unit_number)
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (char_length(full_name) between 2 and 100),
  phone text not null check (phone ~ '^\+?[0-9 ]{8,16}$'),
  building text not null check (char_length(building) between 1 and 40),
  unit_number text not null check (char_length(unit_number) between 1 and 20),
  unit_id uuid references public.units (id),
  role text not null default 'owner' check (role in ('owner', 'admin')),
  status text not null default 'pending'
    check (status in ('pending', 'verified', 'rejected', 'former', 'suspended')),
  lang text not null default 'ar' check (lang in ('ar', 'en')),
  created_at timestamptz not null default now()
);

create table public.verification_requests (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  proof_path text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  note text,
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index verification_requests_one_pending
  on public.verification_requests (profile_id) where status = 'pending';

create table public.trades (
  id serial primary key,
  slug text not null unique,
  name_ar text not null,
  name_en text not null,
  icon text not null default '🔧',
  sort_order int not null default 100
);

create table public.workers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 100),
  phone text not null unique check (phone ~ '^\+?[0-9]{8,15}$'),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  merged_into uuid references public.workers (id),
  created_at timestamptz not null default now()
);

create table public.worker_trades (
  worker_id uuid not null references public.workers (id) on delete cascade,
  trade_id int not null references public.trades (id),
  primary key (worker_id, trade_id)
);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.workers (id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  trade_id int not null references public.trades (id),
  job_date date not null check (job_date <= current_date + 31),
  rating_quality smallint not null check (rating_quality between 1 and 5),
  rating_price smallint not null check (rating_price between 1 and 5),
  rating_punctuality smallint not null check (rating_punctuality between 1 and 5),
  rating_cleanliness smallint not null check (rating_cleanliness between 1 and 5),
  rating_overall smallint not null check (rating_overall between 1 and 5),
  price_level text not null check (price_level in ('budget', 'mid', 'premium')),
  amount_egp integer check (amount_egp is null or amount_egp between 1 and 100000000),
  description text not null check (char_length(description) between 30 and 4000),
  would_hire_again boolean not null,
  status text not null default 'visible' check (status in ('visible', 'hidden', 'flagged')),
  created_at timestamptz not null default now(),
  edited_at timestamptz
);
create index reviews_worker_idx on public.reviews (worker_id, trade_id);
create index reviews_author_idx on public.reviews (author_id);

create table public.review_photos (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references public.reviews (id) on delete cascade,
  path text not null unique,
  sha256 text not null,
  created_at timestamptz not null default now()
);
create index review_photos_hash_idx on public.review_photos (sha256);

-- Old versions of a review, kept when the author edits it.
create table public.review_edits (
  id bigserial primary key,
  review_id uuid not null references public.reviews (id) on delete cascade,
  previous jsonb not null,
  edited_at timestamptz not null default now()
);

create table public.audit_log (
  id bigserial primary key,
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,
  target_table text not null,
  target_id text not null,
  details jsonb,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Helper functions (security definer so RLS policies can call them cheaply)
-- ---------------------------------------------------------------------------

create or replace function public.is_verified()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and (status = 'verified' or role = 'admin')
  );
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and status <> 'suspended'
  );
$$;

-- Keep the old version of a review whenever it is edited.
create or replace function public.keep_review_history()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (to_jsonb(old) - 'status' - 'edited_at') is distinct from (to_jsonb(new) - 'status' - 'edited_at') then
    insert into public.review_edits (review_id, previous) values (old.id, to_jsonb(old));
    new.edited_at := now();
  end if;
  return new;
end;
$$;
create trigger reviews_keep_history before update on public.reviews
  for each row execute function public.keep_review_history();

-- Approve or reject an owner. One admin's decision is enough.
create or replace function public.decide_owner(p_profile_id uuid, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_profile public.profiles;
  v_unit public.units;
  v_count int;
begin
  if not public.is_admin() then
    raise exception 'Only admins can approve owners';
  end if;

  select * into v_profile from public.profiles where id = p_profile_id for update;
  if not found then
    raise exception 'Owner not found';
  end if;

  if p_approve then
    insert into public.units (building, unit_number)
      values (v_profile.building, v_profile.unit_number)
      on conflict (building, unit_number) do nothing;
    select * into v_unit from public.units
      where building = v_profile.building and unit_number = v_profile.unit_number;

    select count(*) into v_count from public.profiles
      where unit_id = v_unit.id and status = 'verified' and id <> p_profile_id;
    if v_count >= v_unit.max_accounts then
      raise exception 'This unit already has % verified accounts', v_unit.max_accounts;
    end if;

    update public.profiles set status = 'verified', unit_id = v_unit.id where id = p_profile_id;
  else
    update public.profiles set status = 'rejected' where id = p_profile_id;
  end if;

  update public.verification_requests
    set status = case when p_approve then 'approved' else 'rejected' end,
        note = p_note, decided_by = auth.uid(), decided_at = now()
    where profile_id = p_profile_id and status = 'pending';

  insert into public.audit_log (actor_id, action, target_table, target_id, details)
    values (auth.uid(), case when p_approve then 'approve_owner' else 'reject_owner' end,
            'profiles', p_profile_id::text, jsonb_build_object('note', p_note));
end;
$$;

-- A rejected owner can fix their details and ask again.
create or replace function public.resubmit_verification(p_proof_path text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set status = 'pending' where id = auth.uid() and status = 'rejected';
  if not found then
    raise exception 'Nothing to resubmit';
  end if;
  insert into public.verification_requests (profile_id, proof_path) values (auth.uid(), p_proof_path);
end;
$$;

-- ---------------------------------------------------------------------------
-- Worker scores per trade
--   * each owner counts once: average each owner's reviews, then average the owners
--   * reviews older than 2 years count half
--   * stars only show after 3 different owners (enforced in the app via reviewer_count)
--   * price level = the level most reviewers reported
-- The view runs as its owner so it can read amounts, and returns rows only to verified users.
-- ---------------------------------------------------------------------------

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
         sum(rating_quality * w) / sum(w) as quality,
         sum(rating_price * w) / sum(w) as price,
         sum(rating_punctuality * w) / sum(w) as punctuality,
         sum(rating_cleanliness * w) / sum(w) as cleanliness,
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

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

alter table public.units enable row level security;
alter table public.profiles enable row level security;
alter table public.verification_requests enable row level security;
alter table public.trades enable row level security;
alter table public.workers enable row level security;
alter table public.worker_trades enable row level security;
alter table public.reviews enable row level security;
alter table public.review_photos enable row level security;
alter table public.review_edits enable row level security;
alter table public.audit_log enable row level security;

-- units: admins only
create policy units_admin on public.units for all using (public.is_admin()) with check (public.is_admin());

-- profiles: you see yourself; verified owners see other verified owners' names; admins see everyone
create policy profiles_select on public.profiles for select using (
  id = auth.uid() or public.is_admin() or (public.is_verified() and status in ('verified', 'former'))
);
create policy profiles_insert_self on public.profiles for insert with check (
  id = auth.uid() and status = 'pending' and role = 'owner' and unit_id is null
);
create policy profiles_update_self on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());
create policy profiles_admin_update on public.profiles for update using (public.is_admin()) with check (public.is_admin());
-- Owners may only change these columns on their own row; status, role and unit go through decide_owner().
revoke update on public.profiles from authenticated;
grant update (full_name, phone, lang) on public.profiles to authenticated;
-- building/unit can only be changed while not yet verified
create or replace function public.lock_verified_unit()
returns trigger language plpgsql as $$
begin
  if old.status = 'verified' and (new.building <> old.building or new.unit_number <> old.unit_number)
     and not public.is_admin() then
    raise exception 'Ask an admin to change your unit';
  end if;
  return new;
end;
$$;
create trigger profiles_lock_unit before update on public.profiles
  for each row execute function public.lock_verified_unit();
grant update (building, unit_number) on public.profiles to authenticated;

-- verification requests: owner creates and sees their own; admins see all
create policy vr_select on public.verification_requests for select using (profile_id = auth.uid() or public.is_admin());
create policy vr_insert on public.verification_requests for insert with check (profile_id = auth.uid());

-- trades: readable by anyone signed in; admins manage
create policy trades_select on public.trades for select using (auth.uid() is not null);
create policy trades_admin on public.trades for all using (public.is_admin()) with check (public.is_admin());

-- workers
create policy workers_select on public.workers for select using (public.is_verified());
create policy workers_insert on public.workers for insert with check (public.is_verified() and created_by = auth.uid());
create policy workers_admin on public.workers for update using (public.is_admin()) with check (public.is_admin());
create policy workers_admin_delete on public.workers for delete using (public.is_admin());

create policy wt_select on public.worker_trades for select using (public.is_verified());
create policy wt_insert on public.worker_trades for insert with check (public.is_verified());
create policy wt_admin_delete on public.worker_trades for delete using (public.is_admin());

-- reviews: verified owners read visible reviews (authors and admins also see their hidden ones)
create policy reviews_select on public.reviews for select using (
  public.is_verified() and (status = 'visible' or author_id = auth.uid() or public.is_admin())
);
create policy reviews_insert on public.reviews for insert with check (
  public.is_verified() and author_id = auth.uid() and status = 'visible'
);
create policy reviews_update_own on public.reviews for update
  using (author_id = auth.uid() and created_at > now() - interval '30 days')
  with check (author_id = auth.uid());
create policy reviews_delete_own on public.reviews for delete
  using (author_id = auth.uid() and created_at > now() - interval '30 days');
create policy reviews_admin on public.reviews for update using (public.is_admin()) with check (public.is_admin());
-- Authors cannot change a review's status themselves.
revoke update on public.reviews from authenticated;
grant update (trade_id, job_date, rating_quality, rating_price, rating_punctuality, rating_cleanliness,
              rating_overall, price_level, amount_egp, description, would_hire_again) on public.reviews to authenticated;
-- The amount paid is never shown next to a reviewer: only the stats view (median) reads it.
revoke select on public.reviews from authenticated, anon;
grant select (id, worker_id, author_id, trade_id, job_date, rating_quality, rating_price, rating_punctuality,
              rating_cleanliness, rating_overall, price_level, description, would_hire_again, status,
              created_at, edited_at) on public.reviews to authenticated;

create policy photos_select on public.review_photos for select using (public.is_verified());
create policy photos_insert on public.review_photos for insert with check (
  public.is_verified()
  and exists (select 1 from public.reviews r where r.id = review_id and r.author_id = auth.uid())
  and split_part(path, '/', 1) = auth.uid()::text
);

create policy edits_select on public.review_edits for select using (
  public.is_admin() or exists (select 1 from public.reviews r where r.id = review_id and r.author_id = auth.uid())
);

create policy audit_admin on public.audit_log for select using (public.is_admin());

grant select on public.worker_trade_stats to authenticated;
revoke all on public.worker_trade_stats from anon;
revoke execute on function public.decide_owner(uuid, boolean, text) from anon;
revoke execute on function public.resubmit_verification(text) from anon;

-- ---------------------------------------------------------------------------
-- Storage: review photos (verified owners) and ownership proofs (admins only)
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('review-photos', 'review-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('proofs', 'proofs', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

create policy "review photos: verified read" on storage.objects for select
  using (bucket_id = 'review-photos' and public.is_verified());
create policy "review photos: upload to own folder" on storage.objects for insert
  with check (bucket_id = 'review-photos' and public.is_verified()
              and (storage.foldername(name))[1] = auth.uid()::text);

create policy "proofs: upload own" on storage.objects for insert
  with check (bucket_id = 'proofs' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "proofs: owner or admin read" on storage.objects for select
  using (bucket_id = 'proofs' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

-- ---------------------------------------------------------------------------
-- Starting list of trades (admins can add more)
-- ---------------------------------------------------------------------------

insert into public.trades (slug, name_ar, name_en, icon, sort_order) values
  ('plumbing',    'سباكة',        'Plumbing',         '🚿', 10),
  ('electrical',  'كهرباء',        'Electrical',       '💡', 20),
  ('carpentry',   'نجارة',        'Carpentry',        '🪚', 30),
  ('painting',    'نقاشة ودهانات', 'Painting',         '🎨', 40),
  ('tiling',      'سيراميك ورخام', 'Tiling & marble',  '🧱', 50),
  ('gypsum',      'جبس بورد',      'Gypsum board',     '🏛️', 60),
  ('ac',          'تكييف',        'Air conditioning', '❄️', 70),
  ('aluminum',    'ألوميتال',      'Aluminum & glass', '🪟', 80),
  ('plastering',  'محارة',        'Plastering',       '🧰', 90),
  ('ironwork',    'حدادة',        'Ironwork',         '⚒️', 100),
  ('kitchens',    'مطابخ',        'Kitchens',         '🍳', 110),
  ('landscaping', 'تنسيق حدائق',   'Landscaping',      '🌿', 120);

-- ---------------------------------------------------------------------------
-- Privacy: other owners see a neighbor's name and building, never their phone or unit number.
-- Owners read their own full row through my_profile(); admins use list_pending_owners().
-- ---------------------------------------------------------------------------

revoke select on public.profiles from authenticated, anon;
grant select (id, full_name, building, role, status, lang, created_at) on public.profiles to authenticated;

create or replace function public.my_profile()
returns setof public.profiles language sql stable security definer set search_path = public as $$
  select * from public.profiles where id = auth.uid();
$$;

create or replace function public.list_pending_owners()
returns table (
  id uuid, full_name text, phone text, building text, unit_number text, email text,
  proof_path text, requested_at timestamptz, unit_verified_count int
) language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can see pending owners';
  end if;
  return query
    select p.id, p.full_name, p.phone, p.building, p.unit_number, u.email::text,
           vr.proof_path, vr.created_at,
           (select count(*)::int from public.profiles p2
              where p2.building = p.building and p2.unit_number = p.unit_number and p2.status = 'verified')
    from public.profiles p
    join auth.users u on u.id = p.id
    left join lateral (
      select v.proof_path, v.created_at from public.verification_requests v
      where v.profile_id = p.id and v.status = 'pending' order by v.created_at desc limit 1
    ) vr on true
    where p.status = 'pending'
    order by vr.created_at nulls last;
end;
$$;

revoke execute on function public.my_profile() from anon;
revoke execute on function public.list_pending_owners() from anon;
