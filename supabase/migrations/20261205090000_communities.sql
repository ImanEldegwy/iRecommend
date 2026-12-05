-- Communities: iRecommend becomes a platform of separate communities (compounds, neighborhoods).
--
--   * Anyone can request a new community; a platform admin (profiles.role = 'admin') approves it.
--     The person who asked becomes its leader.
--   * People join with the community's invite code; a leader approves them (this replaces the
--     old app-wide owner approval).
--   * Each community is its own tenant: workers, reviews, questions, answers and notifications
--     belong to one community, and members only ever see the community they have open
--     (profiles.current_community_id).
--   * Inside a community, "admin" now means a leader of that community: is_verified() and
--     is_admin() keep their names so the existing rules keep working, scoped to the open community.
--   * Everything that exists today moves into a first community, with today's admins as leaders.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.communities (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  city text check (city is null or char_length(city) <= 80),
  description text check (description is null or char_length(description) <= 1000),
  invite_code text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 10),
  status text not null default 'pending' check (status in ('pending', 'active', 'rejected', 'suspended')),
  created_by uuid references public.profiles (id) on delete set null,
  decision_note text check (decision_note is null or char_length(decision_note) <= 500),
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.memberships (
  community_id uuid not null references public.communities (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('member', 'leader')),
  status text not null default 'pending' check (status in ('pending', 'verified', 'rejected', 'former', 'suspended')),
  building text not null check (char_length(building) between 1 and 40),
  unit_number text not null check (char_length(unit_number) between 1 and 20),
  unit_id uuid references public.units (id),
  proof_path text,
  note text check (note is null or char_length(note) <= 500),
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (community_id, user_id)
);
create index memberships_user_idx on public.memberships (user_id);
create index memberships_pending_idx on public.memberships (community_id, created_at) where status = 'pending';

-- The community a person has open. Building, unit, status and role now live on the membership.
alter table public.profiles add column current_community_id uuid references public.communities (id) on delete set null;
alter table public.profiles alter column building drop not null, alter column unit_number drop not null;

-- ---------------------------------------------------------------------------
-- Helpers (security definer so policies can call them without recursion)
-- ---------------------------------------------------------------------------

-- The open community, but only if the person is a verified member of it and it is active.
create or replace function public.current_community()
returns uuid language sql stable security definer set search_path = public as $$
  select p.current_community_id
  from public.profiles p
  join public.memberships m on m.community_id = p.current_community_id and m.user_id = p.id and m.status = 'verified'
  join public.communities c on c.id = m.community_id and c.status = 'active'
  where p.id = auth.uid();
$$;

-- Platform owner(s): approve new communities. Not a member of every community.
create or replace function public.is_platform_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- Verified member of the open community.
create or replace function public.is_verified()
returns boolean language sql stable security definer set search_path = public as $$
  select public.current_community() is not null;
$$;

-- Leader of the open community.
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.memberships
    where community_id = public.current_community() and user_id = auth.uid() and role = 'leader' and status = 'verified'
  );
$$;

-- Does this person share the open community with me (as a current or former member)?
create or replace function public.in_my_community(p_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.memberships
    where community_id = public.current_community() and user_id = p_user_id and status in ('verified', 'former')
  );
$$;

-- ---------------------------------------------------------------------------
-- Everything belongs to a community
-- ---------------------------------------------------------------------------

alter table public.units add column community_id uuid references public.communities (id) on delete cascade;
alter table public.workers add column community_id uuid references public.communities (id) on delete cascade;
alter table public.reviews add column community_id uuid references public.communities (id) on delete cascade;
alter table public.questions add column community_id uuid references public.communities (id) on delete cascade;
alter table public.answers add column community_id uuid references public.communities (id) on delete cascade;
alter table public.notifications add column community_id uuid references public.communities (id) on delete cascade;
alter table public.audit_log add column community_id uuid references public.communities (id) on delete cascade;

-- Move today's data into the first community.
do $$
declare
  v_id uuid;
begin
  if exists (select 1 from public.profiles) then
    insert into public.communities (name, status, created_by, decided_at)
    values ('My compound', 'active',
            (select id from public.profiles where role = 'admin' order by created_at limit 1), now())
    returning id into v_id;

    insert into public.memberships (community_id, user_id, role, status, building, unit_number, unit_id, proof_path, created_at)
    select v_id, p.id,
           case when p.role = 'admin' then 'leader' else 'member' end,
           case when p.role = 'admin' then 'verified' else p.status end,
           coalesce(p.building, '-'), coalesce(p.unit_number, '-'), p.unit_id,
           (select vr.proof_path from public.verification_requests vr where vr.profile_id = p.id order by vr.created_at desc limit 1),
           p.created_at
    from public.profiles p;

    update public.profiles set current_community_id = v_id;
    update public.units set community_id = v_id;
    update public.workers set community_id = v_id;
    update public.reviews set community_id = v_id;
    update public.questions set community_id = v_id;
    update public.answers set community_id = v_id;
    update public.notifications set community_id = v_id;
    update public.audit_log set community_id = v_id;
  end if;
end $$;

alter table public.units
  alter column community_id set not null,
  drop constraint units_building_unit_number_key,
  add constraint units_community_building_unit_key unique (community_id, building, unit_number);

-- The same worker can be listed separately in two communities.
alter table public.workers
  alter column community_id set not null,
  alter column community_id set default public.current_community(),
  drop constraint workers_phone_key,
  add constraint workers_community_phone_key unique (community_id, phone);
create index workers_community_idx on public.workers (community_id);

alter table public.reviews alter column community_id set not null, alter column community_id set default public.current_community();
alter table public.questions alter column community_id set not null, alter column community_id set default public.current_community();
alter table public.answers alter column community_id set not null, alter column community_id set default public.current_community();
alter table public.notifications alter column community_id set not null;
create index questions_community_idx on public.questions (community_id, last_activity_at desc);

-- Authors are members of the community they post in. These also let the app show the author's
-- building in that community (memberships embed).
alter table public.reviews add constraint reviews_author_membership_fkey
  foreign key (community_id, author_id) references public.memberships (community_id, user_id);
alter table public.questions add constraint questions_author_membership_fkey
  foreign key (community_id, author_id) references public.memberships (community_id, user_id);
alter table public.answers add constraint answers_author_membership_fkey
  foreign key (community_id, author_id) references public.memberships (community_id, user_id);

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

alter table public.communities enable row level security;
alter table public.memberships enable row level security;

-- Communities: members see their communities; whoever asked sees their request; platform admins see all.
create policy communities_select on public.communities for select using (
  public.is_platform_admin() or created_by = auth.uid()
  or exists (select 1 from public.memberships m where m.community_id = id and m.user_id = auth.uid())
);
create policy communities_leader_update on public.communities for update
  using (id = public.current_community() and public.is_admin())
  with check (id = public.current_community() and public.is_admin());
revoke insert, update, delete on public.communities from authenticated;
grant update (name, city, description) on public.communities to authenticated;
revoke all on public.communities from anon;

-- Memberships: your own; members of the open community see each other (no unit numbers); leaders and
-- platform admins go through functions for the private columns.
create policy memberships_select on public.memberships for select using (
  user_id = auth.uid() or public.is_platform_admin()
  or (community_id = public.current_community() and (status in ('verified', 'former') or public.is_admin()))
);
revoke insert, update, delete on public.memberships from authenticated;
revoke select on public.memberships from authenticated, anon;
grant select (community_id, user_id, role, status, building, created_at) on public.memberships to authenticated;

-- Profiles: yourself, people in your open community, and platform admins.
drop policy profiles_select on public.profiles;
create policy profiles_select on public.profiles for select using (
  id = auth.uid() or public.is_platform_admin() or public.in_my_community(id)
);
drop policy profiles_admin_update on public.profiles;
create policy profiles_admin_update on public.profiles for update using (public.is_platform_admin()) with check (public.is_platform_admin());
drop trigger profiles_lock_unit on public.profiles;
drop function public.lock_verified_unit();
grant update (current_community_id) on public.profiles to authenticated;

-- Units: leaders of the community.
drop policy units_admin on public.units;
create policy units_admin on public.units for all
  using (public.is_admin() and community_id = public.current_community())
  with check (public.is_admin() and community_id = public.current_community());

-- Trades are shared by all communities: only platform admins change them.
drop policy trades_admin on public.trades;
create policy trades_admin on public.trades for all using (public.is_platform_admin()) with check (public.is_platform_admin());

-- Workers
drop policy workers_select on public.workers;
drop policy workers_insert on public.workers;
drop policy workers_admin on public.workers;
drop policy workers_admin_delete on public.workers;
create policy workers_select on public.workers for select using (community_id = public.current_community());
create policy workers_insert on public.workers for insert with check (
  community_id = public.current_community() and created_by = auth.uid()
);
create policy workers_admin on public.workers for update
  using (public.is_admin() and community_id = public.current_community())
  with check (public.is_admin() and community_id = public.current_community());
create policy workers_admin_delete on public.workers for delete
  using (public.is_admin() and community_id = public.current_community());

-- Worker trades follow their worker (workers' own policy limits the subquery to the open community).
drop policy wt_select on public.worker_trades;
drop policy wt_insert on public.worker_trades;
drop policy wt_admin_delete on public.worker_trades;
create policy wt_select on public.worker_trades for select using (
  exists (select 1 from public.workers w where w.id = worker_id)
);
create policy wt_insert on public.worker_trades for insert with check (
  exists (select 1 from public.workers w where w.id = worker_id)
);
create policy wt_admin_delete on public.worker_trades for delete using (
  public.is_admin() and exists (select 1 from public.workers w where w.id = worker_id)
);

-- Reviews
drop policy reviews_select on public.reviews;
drop policy reviews_insert on public.reviews;
drop policy reviews_admin on public.reviews;
create policy reviews_select on public.reviews for select using (
  community_id = public.current_community() and (status = 'visible' or author_id = auth.uid() or public.is_admin())
);
create policy reviews_insert on public.reviews for insert with check (
  community_id = public.current_community() and author_id = auth.uid() and status = 'pending'
  and exists (select 1 from public.workers w where w.id = worker_id and w.community_id = reviews.community_id)
);
create policy reviews_admin on public.reviews for update
  using (public.is_admin() and community_id = public.current_community())
  with check (public.is_admin() and community_id = public.current_community());
-- Readable so the app can show the author's building in this community (memberships embed).
grant select (community_id) on public.reviews to authenticated;

drop policy photos_select on public.review_photos;
drop policy photos_insert on public.review_photos;
create policy photos_select on public.review_photos for select using (
  exists (select 1 from public.reviews r where r.id = review_id)
);
create policy photos_insert on public.review_photos for insert with check (
  exists (select 1 from public.reviews r where r.id = review_id and r.author_id = auth.uid())
  and split_part(path, '/', 1) = auth.uid()::text
);

drop policy edits_select on public.review_edits;
create policy edits_select on public.review_edits for select using (
  exists (select 1 from public.reviews r where r.id = review_id and (r.author_id = auth.uid() or public.is_admin()))
);

drop policy audit_admin on public.audit_log;
create policy audit_admin on public.audit_log for select using (
  public.is_platform_admin() or (public.is_admin() and community_id = public.current_community())
);

-- Questions and answers
drop policy questions_select on public.questions;
drop policy questions_insert on public.questions;
drop policy questions_delete_own on public.questions;
drop policy questions_admin on public.questions;
create policy questions_select on public.questions for select using (
  community_id = public.current_community() and (status = 'visible' or author_id = auth.uid() or public.is_admin())
);
create policy questions_insert on public.questions for insert with check (
  community_id = public.current_community() and author_id = auth.uid() and status = 'visible'
);
create policy questions_delete_own on public.questions for delete using (
  community_id = public.current_community() and (author_id = auth.uid() or public.is_admin())
);
create policy questions_admin on public.questions for update
  using (public.is_admin() and community_id = public.current_community())
  with check (public.is_admin() and community_id = public.current_community());

drop policy answers_select on public.answers;
drop policy answers_insert on public.answers;
drop policy answers_delete_own on public.answers;
drop policy answers_admin on public.answers;
create policy answers_select on public.answers for select using (
  community_id = public.current_community() and (status = 'visible' or author_id = auth.uid() or public.is_admin())
  and exists (select 1 from public.questions q where q.id = question_id)
);
create policy answers_insert on public.answers for insert with check (
  community_id = public.current_community() and author_id = auth.uid() and status = 'visible'
  and exists (select 1 from public.questions q where q.id = question_id and q.status = 'visible'
              and q.community_id = answers.community_id)
);
create policy answers_delete_own on public.answers for delete using (
  community_id = public.current_community() and (author_id = auth.uid() or public.is_admin())
);
create policy answers_admin on public.answers for update
  using (public.is_admin() and community_id = public.current_community())
  with check (public.is_admin() and community_id = public.current_community());

-- Notifications: your own, for the community you have open.
drop policy notifications_own on public.notifications;
drop policy notifications_mark_read on public.notifications;
create policy notifications_own on public.notifications for select using (
  user_id = auth.uid() and community_id = public.current_community()
);
create policy notifications_mark_read on public.notifications for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Review photos in storage: readable only through a review the reader can see.
drop policy "review photos: verified read" on storage.objects;
create policy "review photos: verified read" on storage.objects for select using (
  bucket_id = 'review-photos' and exists (select 1 from public.review_photos ph where ph.path = name)
);
drop policy "review photos: upload to own folder" on storage.objects;
create policy "review photos: upload to own folder" on storage.objects for insert with check (
  bucket_id = 'review-photos' and public.is_verified() and (storage.foldername(name))[1] = auth.uid()::text
);
-- Proofs: the person who uploaded it, or a leader of the community they asked to join.
create or replace function public.can_see_proof(p_path text)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin() and exists (
    select 1 from public.memberships m where m.proof_path = p_path and m.community_id = public.current_community()
  );
$$;
drop policy "proofs: owner or admin read" on storage.objects;
create policy "proofs: owner or admin read" on storage.objects for select using (
  bucket_id = 'proofs' and ((storage.foldername(name))[1] = auth.uid()::text or public.can_see_proof(name))
);

-- Stats only cover the open community.
create or replace view public.worker_trade_stats as
with live as (
  select r.*,
         case when r.job_date < current_date - interval '2 years' then 0.5 else 1.0 end as w
  from public.reviews r
  join public.workers wk on wk.id = r.worker_id and wk.merged_into is null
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
join public.workers wk on wk.id = wt.worker_id and wk.merged_into is null
left join per_author pa on pa.worker_id = wt.worker_id and pa.trade_id = wt.trade_id
left join price_mode pm on pm.worker_id = wt.worker_id and pm.trade_id = wt.trade_id
left join amounts am on am.worker_id = wt.worker_id and am.trade_id = wt.trade_id
left join review_counts rc on rc.worker_id = wt.worker_id and rc.trade_id = wt.trade_id
where wk.community_id = public.current_community()
group by wt.worker_id, wt.trade_id, wk.name, wk.phone, wk.created_at;

-- ---------------------------------------------------------------------------
-- Communities: request, approve, join, switch
-- ---------------------------------------------------------------------------

-- Ask for a new community. It waits for a platform admin; the person asking becomes its leader.
create or replace function public.create_community(
  p_name text, p_city text, p_description text, p_building text, p_unit_number text
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
begin
  if not exists (select 1 from public.profiles where id = auth.uid()) then
    raise exception 'Finish your profile first';
  end if;
  if (select count(*) from public.communities where created_by = auth.uid() and status = 'pending') >= 3 then
    raise exception 'You already have communities waiting for approval';
  end if;
  insert into public.communities (name, city, description, created_by)
    values (trim(p_name), nullif(trim(p_city), ''), nullif(trim(p_description), ''), auth.uid())
    returning id into v_id;
  insert into public.memberships (community_id, user_id, role, status, building, unit_number)
    values (v_id, auth.uid(), 'leader', 'verified', trim(p_building), trim(p_unit_number));
  return v_id;
end;
$$;

create or replace function public.decide_community(p_community_id uuid, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_creator uuid;
begin
  if not public.is_platform_admin() then
    raise exception 'Only platform admins can approve communities';
  end if;
  update public.communities
    set status = case when p_approve then 'active' else 'rejected' end,
        decision_note = nullif(trim(p_note), ''), decided_by = auth.uid(), decided_at = now()
    where id = p_community_id and status = 'pending'
    returning created_by into v_creator;
  if not found then
    raise exception 'Community not found or already decided';
  end if;
  -- Open the new community for its leader if nothing usable is open for them.
  if p_approve then
    update public.profiles p set current_community_id = p_community_id
      where p.id = v_creator and not exists (
        select 1 from public.memberships m join public.communities c on c.id = m.community_id
        where m.community_id = p.current_community_id and m.user_id = p.id
          and m.status = 'verified' and c.status = 'active');
  end if;
  insert into public.audit_log (actor_id, action, target_table, target_id, community_id, details)
    values (auth.uid(), case when p_approve then 'approve_community' else 'reject_community' end,
            'communities', p_community_id::text, p_community_id, jsonb_build_object('note', p_note));
end;
$$;

create or replace function public.list_pending_communities()
returns table (id uuid, name text, city text, description text, created_at timestamptz,
               requester_name text, requester_phone text, requester_email text, building text, unit_number text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Only platform admins can see communities waiting for approval';
  end if;
  return query
    select c.id, c.name, c.city, c.description, c.created_at,
           p.full_name, p.phone, u.email::text, m.building, m.unit_number
    from public.communities c
    left join public.profiles p on p.id = c.created_by
    left join auth.users u on u.id = c.created_by
    left join public.memberships m on m.community_id = c.id and m.user_id = c.created_by
    where c.status = 'pending'
    order by c.created_at;
end;
$$;

-- What the join page shows before someone is a member: just the name and city.
create or replace function public.community_by_invite(p_code text)
returns table (id uuid, name text, city text, status text)
language sql stable security definer set search_path = public as $$
  select id, name, city, status from public.communities where invite_code = lower(trim(p_code)) and status = 'active';
$$;

-- Ask to join with an invite code. A leader approves the request.
create or replace function public.join_community(p_code text, p_building text, p_unit_number text, p_proof_path text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_status text;
begin
  if not exists (select 1 from public.profiles where id = auth.uid()) then
    raise exception 'Finish your profile first';
  end if;
  select id into v_id from public.communities where invite_code = lower(trim(p_code)) and status = 'active';
  if v_id is null then
    raise exception 'Invite code not found';
  end if;
  select status into v_status from public.memberships where community_id = v_id and user_id = auth.uid();
  if v_status is null then
    insert into public.memberships (community_id, user_id, building, unit_number, proof_path)
      values (v_id, auth.uid(), trim(p_building), trim(p_unit_number), p_proof_path);
  elsif v_status = 'rejected' then
    update public.memberships
      set status = 'pending', building = trim(p_building), unit_number = trim(p_unit_number),
          proof_path = coalesce(p_proof_path, proof_path), note = null, decided_by = null, decided_at = null,
          created_at = now()
      where community_id = v_id and user_id = auth.uid();
  end if;
  return v_id;
end;
$$;

-- Leaders read the invite code of the open community.
create or replace function public.my_invite_code()
returns text language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Only leaders can see the invite code';
  end if;
  return (select invite_code from public.communities where id = public.current_community());
end;
$$;

create or replace function public.new_invite_code()
returns text language plpgsql security definer set search_path = public as $$
declare
  v_code text := substr(replace(gen_random_uuid()::text, '-', ''), 1, 10);
begin
  if not public.is_admin() then
    raise exception 'Only leaders can change the invite code';
  end if;
  update public.communities set invite_code = v_code where id = public.current_community();
  return v_code;
end;
$$;

-- All of my communities, with my own membership details.
create or replace function public.my_communities()
returns table (id uuid, name text, city text, community_status text, role text, status text,
               building text, unit_number text, note text, is_current boolean)
language sql stable security definer set search_path = public as $$
  select c.id, c.name, c.city, c.status, m.role, m.status, m.building, m.unit_number,
         coalesce(m.note, c.decision_note), c.id = public.current_community()
  from public.memberships m
  join public.communities c on c.id = m.community_id
  where m.user_id = auth.uid()
  order by (c.id = public.current_community()) desc nulls last, m.created_at;
$$;

-- Make sure a usable community is open: keep the open one if it still works, otherwise open the
-- first community where I'm a verified member. Returns the open community (or nothing).
create or replace function public.open_community()
returns table (id uuid, name text, role text, building text, unit_number text, status text)
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid := public.current_community();
begin
  if v_id is null then
    select m.community_id into v_id
    from public.memberships m join public.communities c on c.id = m.community_id
    where m.user_id = auth.uid() and m.status = 'verified' and c.status = 'active'
    order by m.created_at limit 1;
    if v_id is not null then
      update public.profiles set current_community_id = v_id where profiles.id = auth.uid();
    end if;
  end if;
  return query
    select c.id, c.name, m.role, m.building, m.unit_number, m.status
    from public.communities c join public.memberships m on m.community_id = c.id and m.user_id = auth.uid()
    where c.id = v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Leader tools, now scoped to the open community
-- ---------------------------------------------------------------------------

-- Approve or reject a member of the open community. One leader's decision is enough.
drop function public.decide_owner(uuid, boolean, text);
create or replace function public.decide_owner(p_profile_id uuid, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_cid uuid := public.current_community();
  v_member public.memberships;
  v_unit public.units;
  v_count int;
begin
  if not public.is_admin() then
    raise exception 'Only leaders can approve members';
  end if;

  select * into v_member from public.memberships
    where community_id = v_cid and user_id = p_profile_id and status = 'pending' for update;
  if not found then
    raise exception 'No request waiting from this person';
  end if;

  if p_approve then
    insert into public.units (community_id, building, unit_number)
      values (v_cid, v_member.building, v_member.unit_number)
      on conflict (community_id, building, unit_number) do nothing;
    select * into v_unit from public.units
      where community_id = v_cid and building = v_member.building and unit_number = v_member.unit_number;

    select count(*) into v_count from public.memberships
      where community_id = v_cid and unit_id = v_unit.id and status = 'verified' and user_id <> p_profile_id;
    if v_count >= v_unit.max_accounts then
      raise exception 'This unit already has % verified accounts', v_unit.max_accounts;
    end if;

    update public.memberships set status = 'verified', unit_id = v_unit.id, note = nullif(trim(p_note), ''),
                                  decided_by = auth.uid(), decided_at = now()
      where community_id = v_cid and user_id = p_profile_id;
    -- Open it for them if they have nothing open yet.
    update public.profiles set current_community_id = v_cid
      where id = p_profile_id and (current_community_id is null or not exists (
        select 1 from public.memberships m where m.community_id = profiles.current_community_id
          and m.user_id = profiles.id and m.status = 'verified'));
  else
    update public.memberships set status = 'rejected', note = nullif(trim(p_note), ''),
                                  decided_by = auth.uid(), decided_at = now()
      where community_id = v_cid and user_id = p_profile_id;
  end if;

  insert into public.audit_log (actor_id, action, target_table, target_id, community_id, details)
    values (auth.uid(), case when p_approve then 'approve_owner' else 'reject_owner' end,
            'memberships', p_profile_id::text, v_cid, jsonb_build_object('note', p_note));
end;
$$;

-- Leaders can make another verified member a leader too (or step someone down).
create or replace function public.set_member_role(p_user_id uuid, p_leader boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_cid uuid := public.current_community();
begin
  if not public.is_admin() then
    raise exception 'Only leaders can change roles';
  end if;
  if not p_leader and (select count(*) from public.memberships
                       where community_id = v_cid and role = 'leader' and status = 'verified' and user_id <> p_user_id) = 0 then
    raise exception 'A community needs at least one leader';
  end if;
  update public.memberships set role = case when p_leader then 'leader' else 'member' end
    where community_id = v_cid and user_id = p_user_id and status = 'verified';
  if not found then
    raise exception 'Member not found';
  end if;
  insert into public.audit_log (actor_id, action, target_table, target_id, community_id, details)
    values (auth.uid(), case when p_leader then 'make_leader' else 'remove_leader' end,
            'memberships', p_user_id::text, v_cid, '{}'::jsonb);
end;
$$;

drop function public.list_pending_owners();
create or replace function public.list_pending_owners()
returns table (
  id uuid, full_name text, phone text, building text, unit_number text, email text,
  proof_path text, requested_at timestamptz, unit_verified_count int
) language plpgsql stable security definer set search_path = public as $$
declare
  v_cid uuid := public.current_community();
begin
  if not public.is_admin() then
    raise exception 'Only leaders can see people waiting to join';
  end if;
  return query
    select p.id, p.full_name, p.phone, m.building, m.unit_number, u.email::text, m.proof_path, m.created_at,
           (select count(*)::int from public.memberships m2
              where m2.community_id = v_cid and m2.building = m.building and m2.unit_number = m.unit_number
                and m2.status = 'verified')
    from public.memberships m
    join public.profiles p on p.id = m.user_id
    join auth.users u on u.id = m.user_id
    where m.community_id = v_cid and m.status = 'pending'
    order by m.created_at;
end;
$$;

-- No longer used: joining a community replaces re-applying.
drop function public.resubmit_verification(text);

create or replace function public.decide_review(p_review_id uuid, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Only leaders can approve reviews';
  end if;
  update public.reviews
    set status = case when p_approve then 'visible' else 'rejected' end,
        moderation_note = nullif(trim(p_note), ''),
        moderated_by = auth.uid(),
        moderated_at = now()
    where id = p_review_id and status = 'pending' and community_id = public.current_community();
  if not found then
    raise exception 'Review not found or already decided';
  end if;
  insert into public.audit_log (actor_id, action, target_table, target_id, community_id, details)
    values (auth.uid(), case when p_approve then 'approve_review' else 'reject_review' end,
            'reviews', p_review_id::text, public.current_community(), jsonb_build_object('note', p_note));
end;
$$;

create or replace function public.list_pending_reviews()
returns table (
  id uuid, worker_id uuid, worker_name text, worker_phone text, trade_id int,
  author_name text, author_building text, job_date date,
  rating_overall smallint, rating_quality smallint, rating_price smallint,
  rating_punctuality smallint, rating_cleanliness smallint,
  price_level text, amount_egp int, description text, would_hire_again boolean,
  created_at timestamptz, edited_at timestamptz, photo_paths text[], author_review_count int
) language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Only leaders can see reviews waiting for approval';
  end if;
  return query
    select r.id, r.worker_id, w.name, w.phone, r.trade_id,
           p.full_name, m.building, r.job_date,
           r.rating_overall, r.rating_quality, r.rating_price, r.rating_punctuality, r.rating_cleanliness,
           r.price_level, r.amount_egp, r.description, r.would_hire_again,
           r.created_at, r.edited_at,
           coalesce((select array_agg(ph.path order by ph.created_at) from public.review_photos ph where ph.review_id = r.id), '{}'),
           (select count(*)::int from public.reviews r2 where r2.author_id = r.author_id and r2.worker_id = r.worker_id)
    from public.reviews r
    join public.workers w on w.id = r.worker_id
    join public.profiles p on p.id = r.author_id
    join public.memberships m on m.community_id = r.community_id and m.user_id = r.author_id
    where r.status = 'pending' and r.community_id = public.current_community()
    order by r.created_at;
end;
$$;

create or replace function public.set_post_status(p_kind text, p_id uuid, p_hidden boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Only leaders can hide posts';
  end if;
  if p_kind = 'question' then
    update public.questions set status = case when p_hidden then 'hidden' else 'visible' end
      where id = p_id and community_id = public.current_community();
  elsif p_kind = 'answer' then
    update public.answers set status = case when p_hidden then 'hidden' else 'visible' end
      where id = p_id and community_id = public.current_community();
  else
    raise exception 'Unknown post kind';
  end if;
  if not found then
    raise exception 'Post not found';
  end if;
  insert into public.audit_log (actor_id, action, target_table, target_id, community_id, details)
    values (auth.uid(), case when p_hidden then 'hide_post' else 'show_post' end,
            case when p_kind = 'question' then 'questions' else 'answers' end, p_id::text,
            public.current_community(), '{}'::jsonb);
end;
$$;

-- Notifications go to members of the question's community only.
create or replace function public.notify_new_question()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.notifications (user_id, kind, question_id, actor_id, community_id)
  select m.user_id, 'new_question', new.id, new.author_id, new.community_id
  from public.memberships m
  where m.community_id = new.community_id and m.status = 'verified' and m.user_id <> new.author_id;
  return new;
end;
$$;

create or replace function public.notify_new_answer()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.notifications (user_id, kind, question_id, actor_id, community_id)
  select distinct u, 'new_answer', new.question_id, new.author_id, new.community_id
  from (
    select q.author_id as u from public.questions q where q.id = new.question_id
    union
    select a.author_id from public.answers a where a.question_id = new.question_id and a.status = 'visible'
  ) people
  where u <> new.author_id
    and exists (select 1 from public.memberships m
                where m.community_id = new.community_id and m.user_id = u and m.status = 'verified');
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Function permissions
-- ---------------------------------------------------------------------------

revoke execute on function public.create_community(text, text, text, text, text) from anon, public;
revoke execute on function public.decide_community(uuid, boolean, text) from anon, public;
revoke execute on function public.list_pending_communities() from anon, public;
revoke execute on function public.community_by_invite(text) from anon, public;
revoke execute on function public.join_community(text, text, text, text) from anon, public;
revoke execute on function public.my_invite_code() from anon, public;
revoke execute on function public.new_invite_code() from anon, public;
revoke execute on function public.my_communities() from anon, public;
revoke execute on function public.open_community() from anon, public;
revoke execute on function public.decide_owner(uuid, boolean, text) from anon, public;
revoke execute on function public.set_member_role(uuid, boolean) from anon, public;
revoke execute on function public.list_pending_owners() from anon, public;
grant execute on function public.create_community(text, text, text, text, text) to authenticated;
grant execute on function public.decide_community(uuid, boolean, text) to authenticated;
grant execute on function public.list_pending_communities() to authenticated;
grant execute on function public.community_by_invite(text) to authenticated;
grant execute on function public.join_community(text, text, text, text) to authenticated;
grant execute on function public.my_invite_code() to authenticated;
grant execute on function public.new_invite_code() to authenticated;
grant execute on function public.my_communities() to authenticated;
grant execute on function public.open_community() to authenticated;
grant execute on function public.decide_owner(uuid, boolean, text) to authenticated;
grant execute on function public.set_member_role(uuid, boolean) to authenticated;
grant execute on function public.list_pending_owners() to authenticated;

notify pgrst, 'reload schema';
