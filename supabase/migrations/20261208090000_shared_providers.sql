-- One provider, many communities (Iman, 2026-12-08: "Option B").
--   * Phone numbers are stored in one form (+20...). Egyptian landlines (02..., 03..., 0xx...) are accepted
--     for recommendations, as well as mobiles.
--   * providers: one row per real person or business across Lamma, found by phone (provider_phones).
--     Each community's recommendation (workers) is a listing that points to a provider. Listings keep their
--     own name, categories, reviews and leader approval, exactly as before.
--   * Other communities add only a star average and a count, never review text or who wrote it, and only
--     with at least 3 reviewers from at least 2 other communities. Each reviewer counts once (latest review).
--   * Leaders can turn sharing off for their community (communities.share_ratings). It works both ways:
--     a community that does not share does not see other communities' stars either.
--   * Leaders can keep one recommendation apart from the shared provider (workers.link_provider = false),
--     for a number that several people share (an office, a shop).
--   * providers and provider_phones are never read directly by members: only through the functions below.

-- ---------------------------------------------------------------------------
-- One phone format
-- ---------------------------------------------------------------------------
-- Egyptian mobile (+201[0125]XXXXXXXX) or landline (+20 + area code + number, 8 or 9 digits). Accepts
-- 0..., 20..., +20..., 0020..., Arabic-Indic digits, spaces and dashes. Returns null for anything else.
create or replace function public.normalize_phone(p text)
returns text language plpgsql immutable parallel safe set search_path = public as $$
declare
  d text := regexp_replace(translate(coalesce(p, ''), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789'), '[^0-9]', '', 'g');
begin
  if d like '00%' then d := substr(d, 3); end if;
  if d like '20%' and char_length(d) between 10 and 12 then d := substr(d, 3); end if;
  if d like '0%' then d := substr(d, 2); end if;
  if d ~ '^1[0125][0-9]{8}$' or d ~ '^[2-9][0-9]{7,8}$' then
    return '+20' || d;
  end if;
  return null;
end;
$$;

-- A merged (hidden) recommendation no longer blocks its phone number.
alter table public.workers drop constraint workers_community_phone_key;
create unique index workers_community_phone_live on public.workers (community_id, phone) where merged_into is null;

-- Store existing phones in the one form. Two live recommendations in one community that turn out to have the
-- same number are merged, the newer into the older (the app already stored one form, so this should be rare).
do $$
declare
  r record;
  v_phone text;
  v_dup uuid;
begin
  for r in select id, community_id, phone, merged_into from public.workers order by merged_into is not null, created_at loop
    v_phone := public.normalize_phone(r.phone);
    continue when v_phone is null or v_phone = r.phone;
    select id into v_dup from public.workers
      where community_id = r.community_id and phone = v_phone and merged_into is null and id <> r.id;
    if v_dup is not null and r.merged_into is null then
      insert into public.worker_trades (worker_id, trade_id)
        select v_dup, trade_id from public.worker_trades where worker_id = r.id on conflict do nothing;
      update public.reviews set worker_id = v_dup where worker_id = r.id;
      update public.answers set worker_id = v_dup where worker_id = r.id;
      update public.workers set merged_into = v_dup where merged_into = r.id;
      update public.workers set merged_into = v_dup where id = r.id;
      insert into public.audit_log (actor_id, action, target_table, target_id, community_id, details)
        values (null, 'merge_worker', 'workers', r.id::text, r.community_id, jsonb_build_object('into', v_dup, 'reason', 'same phone'));
    end if;
    update public.workers set phone = v_phone where id = r.id;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Providers
-- ---------------------------------------------------------------------------
create table public.providers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 100),
  created_at timestamptz not null default now()
);

create table public.provider_phones (
  phone text primary key check (phone ~ '^\+20[0-9]{8,10}$'),
  provider_id uuid not null references public.providers (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index provider_phones_provider_idx on public.provider_phones (provider_id);

alter table public.providers enable row level security;
alter table public.provider_phones enable row level security;
revoke all on public.providers, public.provider_phones from public, anon, authenticated;

alter table public.workers
  add column provider_id uuid references public.providers (id),
  add column link_provider boolean not null default true;
create index workers_provider_idx on public.workers (provider_id) where merged_into is null;

alter table public.communities add column share_ratings boolean not null default true;
grant select (share_ratings) on public.communities to authenticated;
grant update (share_ratings) on public.communities to authenticated;

-- The provider for a phone number, created the first time the number is seen.
create or replace function public.provider_for_phone(p_phone text, p_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_pid uuid;
  v_new uuid;
begin
  select provider_id into v_pid from public.provider_phones where phone = p_phone;
  if v_pid is not null then
    return v_pid;
  end if;
  insert into public.providers (name) values (trim(p_name)) returning id into v_new;
  insert into public.provider_phones (phone, provider_id) values (p_phone, v_new)
    on conflict (phone) do nothing returning provider_id into v_pid;
  if v_pid is null then
    -- Someone else added the same number at the same moment: use theirs.
    delete from public.providers where id = v_new;
    select provider_id into v_pid from public.provider_phones where phone = p_phone;
  end if;
  return v_pid;
end;
$$;
revoke execute on function public.provider_for_phone(text, text) from public, anon, authenticated;

-- Link existing recommendations, oldest first, so a provider takes the name of its first listing.
do $$
declare
  r record;
  v_phone text;
  v_pid uuid;
begin
  for r in select id, name, phone from public.workers order by merged_into is not null, created_at loop
    v_phone := public.normalize_phone(r.phone);
    if v_phone is null then
      -- A number that is not Egyptian stays on its own.
      insert into public.providers (name) values (r.name) returning id into v_pid;
      update public.workers set provider_id = v_pid, link_provider = false where id = r.id;
    else
      update public.workers set provider_id = public.provider_for_phone(v_phone, r.name) where id = r.id;
    end if;
  end loop;
end;
$$;
alter table public.workers alter column provider_id set not null;

-- Every new or changed recommendation: one phone form, and the right provider.
create or replace function public.workers_link_provider()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_phone text := public.normalize_phone(new.phone);
begin
  if v_phone is null then
    raise exception 'Please check the phone number';
  end if;
  new.phone := v_phone;
  if tg_op = 'UPDATE' and new.phone = old.phone and new.link_provider = old.link_provider and new.provider_id = old.provider_id then
    return new;
  end if;
  if new.link_provider then
    new.provider_id := public.provider_for_phone(v_phone, new.name);
  elsif tg_op = 'INSERT' or old.link_provider then
    -- Kept apart: a provider of its own that no other community can find.
    insert into public.providers (name) values (trim(new.name)) returning id into new.provider_id;
  else
    new.provider_id := old.provider_id;
  end if;
  return new;
end;
$$;
create trigger workers_link_provider before insert or update of phone, link_provider, provider_id on public.workers
  for each row execute function public.workers_link_provider();

-- A provider nobody lists any more is removed, with its phone numbers.
create or replace function public.workers_drop_unused_provider()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.provider_id = old.provider_id then
    return null;
  end if;
  delete from public.providers p
    where p.id = old.provider_id
      and not exists (select 1 from public.workers w where w.provider_id = p.id);
  return null;
end;
$$;
create trigger workers_drop_unused_provider after update or delete on public.workers
  for each row execute function public.workers_drop_unused_provider();

-- ---------------------------------------------------------------------------
-- What members see
-- ---------------------------------------------------------------------------
-- Live, linked listings of a provider in other active communities that share, seen from the open community.
create or replace function public.provider_listings_elsewhere(p_provider_id uuid)
returns table (worker_id uuid, community_id uuid)
language sql stable security definer set search_path = public as $$
  select w.id, w.community_id
  from public.workers w
  join public.communities c on c.id = w.community_id and c.status = 'active' and c.share_ratings
  where w.provider_id = p_provider_id and w.link_provider and w.merged_into is null
    and w.community_id <> public.current_community()
    and exists (select 1 from public.communities oc where oc.id = public.current_community() and oc.share_ratings);
$$;
revoke execute on function public.provider_listings_elsewhere(uuid) from public, anon, authenticated;

-- Adding a recommendation: is this number already recommended in other communities? Gives the provider's
-- name and categories to fill in, and how many communities, never which ones.
create or replace function public.provider_elsewhere(p_phone text)
returns table (name text, trade_ids int[], community_count int)
language sql stable security definer set search_path = public as $$
  with p as (
    select pp.provider_id from public.provider_phones pp
    where pp.phone = public.normalize_phone(p_phone) and public.is_verified()
  ),
  l as (select e.* from p, public.provider_listings_elsewhere(p.provider_id) e)
  select pr.name,
         coalesce((select array_agg(distinct wt.trade_id order by wt.trade_id) from public.worker_trades wt where wt.worker_id in (select worker_id from l)), '{}'),
         (select count(distinct community_id) from l)::int
  from p join public.providers pr on pr.id = p.provider_id
  where exists (select 1 from l);
$$;

-- A recommendation's page: how many other communities recommend the same provider, and their stars when
-- at least 3 reviewers from at least 2 communities rated them. Each reviewer counts once, latest review.
create or replace function public.provider_summary(p_worker_id uuid)
returns table (community_count int, reviewer_count int, overall numeric)
language sql stable security definer set search_path = public as $$
  with me as (
    select w.provider_id from public.workers w
    where w.id = p_worker_id and w.community_id = public.current_community() and w.link_provider
      and w.merged_into is null and public.is_verified()
  ),
  l as (select e.* from me, public.provider_listings_elsewhere(me.provider_id) e),
  latest as (
    select distinct on (r.author_id) r.author_id, r.rating_overall, r.community_id
    from public.reviews r join l on l.worker_id = r.worker_id
    where r.status = 'visible'
    order by r.author_id, r.job_date desc, r.created_at desc
  ),
  s as (
    select count(*)::int as n, count(distinct community_id)::int as c, round(avg(rating_overall)::numeric, 1) as avg
    from latest
  )
  select (select count(distinct community_id) from l)::int,
         case when s.n >= 3 and s.c >= 2 then s.n end,
         case when s.n >= 3 and s.c >= 2 then s.avg end
  from s
  where exists (select 1 from l);
$$;

-- Leaders keep a recommendation apart from (or link it back to) the shared provider.
create or replace function public.set_worker_link(p_worker_id uuid, p_link boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_cid uuid := public.current_community();
begin
  if not public.is_admin() then
    raise exception 'Only leaders can change this';
  end if;
  update public.workers set link_provider = p_link
    where id = p_worker_id and community_id = v_cid and merged_into is null;
  if not found then
    raise exception 'Recommendation not found';
  end if;
  insert into public.audit_log (actor_id, action, target_table, target_id, community_id, details)
    values (auth.uid(), 'set_worker_link', 'workers', p_worker_id::text, v_cid, jsonb_build_object('link', p_link));
end;
$$;

-- ---------------------------------------------------------------------------
-- Duplicate checks compare numbers in the one form
-- ---------------------------------------------------------------------------
create or replace function public.similar_workers(p_name text, p_phone text default null)
returns table (id uuid, name text, phone text, match text)
language sql stable security definer set search_path = public as $$
  with q as (select public.normalize_name(p_name) as n, public.normalize_phone(p_phone) as ph),
  w as (
    select wk.id, wk.name, wk.phone, public.normalize_name(wk.name) as n
    from public.workers wk
    where wk.community_id = public.current_community() and wk.merged_into is null
  )
  select w.id, w.name, w.phone,
         case when q.ph is not null and w.phone = q.ph then 'phone' else 'name' end
  from w, q
  where public.is_verified() and (
    (q.ph is not null and w.phone = q.ph)
    or (char_length(q.n) >= 3 and (
         w.n = q.n
         or (char_length(q.n) >= 5 and position(q.n in w.n) > 0)
         or (char_length(w.n) >= 5 and position(w.n in q.n) > 0)
         or (split_part(q.n, ' ', 2) <> '' and split_part(w.n, ' ', 2) <> ''
             and split_part(q.n, ' ', 1) = split_part(w.n, ' ', 1)
             and split_part(q.n, ' ', 2) = split_part(w.n, ' ', 2))))
  )
  order by (q.ph is not null and w.phone = q.ph) desc, w.name
  limit 5;
$$;

create or replace function public.update_worker(p_worker_id uuid, p_name text, p_phone text, p_trade_ids int[])
returns void language plpgsql security definer set search_path = public as $$
declare
  v_cid uuid := public.current_community();
  v_old public.workers;
  v_phone text := public.normalize_phone(p_phone);
begin
  select * into v_old from public.workers where id = p_worker_id and community_id = v_cid and merged_into is null;
  if v_old.id is null then
    raise exception 'Recommendation not found';
  end if;
  if not (public.is_admin() or (public.is_verified() and v_old.created_by = auth.uid())) then
    raise exception 'Only the person who added it or a leader can change it';
  end if;
  if char_length(trim(coalesce(p_name, ''))) not between 2 and 100 or v_phone is null then
    raise exception 'Please check the name and phone';
  end if;
  if coalesce(array_length(p_trade_ids, 1), 0) = 0 then
    raise exception 'Choose at least one category';
  end if;
  if exists (select 1 from public.workers where community_id = v_cid and phone = v_phone and merged_into is null and id <> p_worker_id) then
    raise exception 'Another recommendation already has this phone number' using hint = 'duplicate_phone';
  end if;
  update public.workers set name = trim(p_name), phone = v_phone where id = p_worker_id;
  delete from public.worker_trades wt where wt.worker_id = p_worker_id and not (wt.trade_id = any (p_trade_ids))
    and not exists (select 1 from public.reviews r where r.worker_id = p_worker_id and r.trade_id = wt.trade_id);
  insert into public.worker_trades (worker_id, trade_id)
    select p_worker_id, t.id from public.trades t where t.id = any (p_trade_ids)
    on conflict do nothing;
  insert into public.audit_log (actor_id, action, target_table, target_id, community_id, details)
    values (auth.uid(), 'update_worker', 'workers', p_worker_id::text, v_cid,
            jsonb_build_object('from', jsonb_build_object('name', v_old.name, 'phone', v_old.phone),
                               'to', jsonb_build_object('name', trim(p_name), 'phone', v_phone)));
end;
$$;

revoke execute on function public.normalize_phone(text) from public, anon;
revoke execute on function public.provider_elsewhere(text) from public, anon;
revoke execute on function public.provider_summary(uuid) from public, anon;
revoke execute on function public.set_worker_link(uuid, boolean) from public, anon;
revoke execute on function public.workers_link_provider() from public, anon, authenticated;
revoke execute on function public.workers_drop_unused_provider() from public, anon, authenticated;
grant execute on function public.normalize_phone(text) to authenticated;
grant execute on function public.provider_elsewhere(text) to authenticated;
grant execute on function public.provider_summary(uuid) to authenticated;
grant execute on function public.set_worker_link(uuid, boolean) to authenticated;

notify pgrst, 'reload schema';
