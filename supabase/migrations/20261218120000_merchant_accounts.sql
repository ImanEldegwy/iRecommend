-- Merchant accounts (Iman, 2026-12-18): merchants sign in and have an account, instead of a private link
-- that anyone holding it could use.
--
--   * A merchant registers on /merchant/register (Google sign-in + business details). The business waits for
--     a platform admin to approve it. Until then nobody on it can confirm codes.
--   * A business admins added by hand (before merchants had accounts) has a join code. The first person who
--     joins with it becomes its owner once a platform admin approves them.
--   * The owner invites staff (cashiers) with the same join code; the owner approves or removes each one.
--   * Only approved, active people on an approved business confirm codes, through merchant_redeem().
--     Each use records who confirmed it.
--   * Owners can propose offers; they wait for a platform admin (who sets the communities and commission).
--   * The old private links (/v/<token>) stop working: their functions and the token column are dropped.
-- Apply live after the code is merged and deployed.

-- ---------------------------------------------------------------------------
-- Retire the private links
-- ---------------------------------------------------------------------------
drop function if exists public.vendor_portal(text);
drop function if exists public.vendor_check_code(text, text);
drop function if exists public.vendor_redeem(text, text, numeric);
drop function if exists public.reset_vendor_link(uuid);
alter table public.offer_vendors drop column if exists token;

-- ---------------------------------------------------------------------------
-- Businesses and the people on them
-- ---------------------------------------------------------------------------
alter table public.offer_vendors
  add column status text not null default 'approved' check (status in ('pending', 'approved', 'rejected')),
  add column category text check (category is null or char_length(category) <= 60),
  add column address text check (address is null or char_length(address) <= 200),
  add column join_code text unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
update public.offer_vendors set join_code = upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)) where join_code is null;
alter table public.offer_vendors alter column join_code set not null;

create table public.offer_vendor_members (
  vendor_id uuid not null references public.offer_vendors (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'staff' check (role in ('owner', 'staff')),
  status text not null default 'pending' check (status in ('pending', 'active')),
  created_at timestamptz not null default now(),
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz,
  primary key (vendor_id, user_id)
);
create index offer_vendor_members_user_idx on public.offer_vendor_members (user_id);

alter table public.offer_vendor_members enable row level security;
create policy offer_vendor_members_admin on public.offer_vendor_members for select using (public.is_platform_admin());
revoke all on public.offer_vendor_members from public, anon, authenticated;
grant select on public.offer_vendor_members to authenticated;

-- Who confirmed each use (a merchant's staff member, or the admin).
alter table public.offer_claims add column if not exists confirmed_user uuid references public.profiles (id) on delete set null;

-- Offers proposed by merchants wait for a platform admin.
alter table public.offers drop constraint if exists offers_status_check;
alter table public.offers add constraint offers_status_check check (status in ('pending', 'active', 'paused', 'ended', 'rejected'));
alter table public.offers add column if not exists proposed_by uuid references public.profiles (id) on delete set null;

-- Only approved, active businesses show offers.
create or replace function public.offer_is_live(o public.offers)
returns boolean language sql stable security definer set search_path = public as $$
  select o.status = 'active'
     and o.starts_on <= public.cairo_today()
     and (o.ends_on is null or o.ends_on >= public.cairo_today())
     and public.current_community() is not null
     and (cardinality(o.community_ids) = 0 or public.current_community() = any (o.community_ids))
     and exists (select 1 from public.offer_vendors v where v.id = o.vendor_id and v.active and v.status = 'approved');
$$;

-- An approved, active person on an approved, active business.
create or replace function public.is_merchant_of(p_vendor_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.offer_vendor_members m join public.offer_vendors v on v.id = m.vendor_id
    where m.vendor_id = p_vendor_id and m.user_id = auth.uid() and m.status = 'active'
      and v.status = 'approved' and v.active
  );
$$;

create or replace function public.is_merchant_owner(p_vendor_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.offer_vendor_members m
    where m.vendor_id = p_vendor_id and m.user_id = auth.uid() and m.status = 'active' and m.role = 'owner'
  );
$$;

-- ---------------------------------------------------------------------------
-- Joining
-- ---------------------------------------------------------------------------
-- A new business. The person becomes its owner; the business waits for a platform admin.
create or replace function public.register_merchant(p_name text, p_phone text, p_category text, p_address text)
returns uuid language plpgsql volatile security definer set search_path = public as $$
declare
  v_id uuid;
begin
  if auth.uid() is null or not exists (select 1 from public.profiles where id = auth.uid()) then raise exception 'no_profile'; end if;
  if char_length(trim(coalesce(p_name, ''))) < 2 then raise exception 'invalid_name'; end if;
  if (select count(*) from public.offer_vendor_members m join public.offer_vendors v on v.id = m.vendor_id
      where m.user_id = auth.uid() and v.status = 'pending') >= 3 then
    raise exception 'too_many';
  end if;
  insert into public.offer_vendors (name, phone, category, address, status, commission_pct, created_by)
  values (trim(p_name), nullif(trim(p_phone), ''), nullif(trim(p_category), ''), nullif(trim(p_address), ''), 'pending', 10, auth.uid())
  returning id into v_id;
  insert into public.offer_vendor_members (vendor_id, user_id, role, status) values (v_id, auth.uid(), 'owner', 'active');
  return v_id;
end $$;

-- Join a business with its code: as its owner (if it has none yet; a platform admin approves) or as staff
-- (the owner approves). Returns the business name.
create or replace function public.join_merchant(p_code text)
returns text language plpgsql volatile security definer set search_path = public as $$
declare
  v_vendor public.offer_vendors;
  v_role text;
begin
  if auth.uid() is null or not exists (select 1 from public.profiles where id = auth.uid()) then raise exception 'no_profile'; end if;
  select * into v_vendor from public.offer_vendors where join_code = upper(trim(p_code)) and active and status <> 'rejected';
  if not found then raise exception 'code_not_found'; end if;
  if exists (select 1 from public.offer_vendor_members where vendor_id = v_vendor.id and user_id = auth.uid()) then
    return v_vendor.name;
  end if;
  v_role := case when exists (select 1 from public.offer_vendor_members where vendor_id = v_vendor.id and role = 'owner')
                 then 'staff' else 'owner' end;
  insert into public.offer_vendor_members (vendor_id, user_id, role, status) values (v_vendor.id, auth.uid(), v_role, 'pending');
  return v_vendor.name;
end $$;

-- The businesses I'm on.
create or replace function public.my_merchants()
returns table (id uuid, name text, vendor_status text, active boolean, role text, member_status text)
language sql stable security definer set search_path = public as $$
  select v.id, v.name, v.status, v.active, m.role, m.status
  from public.offer_vendor_members m join public.offer_vendors v on v.id = m.vendor_id
  where m.user_id = auth.uid()
  order by m.status = 'active' desc, v.name;
$$;

-- ---------------------------------------------------------------------------
-- The merchant portal
-- ---------------------------------------------------------------------------
-- Everything a merchant sees about one business: offers, uses, totals, and (for owners) staff.
create or replace function public.merchant_portal(p_vendor_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_vendor public.offer_vendors;
  v_owner boolean := public.is_merchant_owner(p_vendor_id);
  v_month_start timestamptz := date_trunc('month', now() at time zone 'Africa/Cairo') at time zone 'Africa/Cairo';
begin
  if not exists (select 1 from public.offer_vendor_members where vendor_id = p_vendor_id and user_id = auth.uid() and status = 'active') then
    return null;
  end if;
  select * into v_vendor from public.offer_vendors where id = p_vendor_id;
  return jsonb_build_object(
    'id', v_vendor.id, 'name', v_vendor.name, 'status', v_vendor.status, 'active', v_vendor.active,
    'commission_pct', v_vendor.commission_pct, 'is_owner', v_owner,
    'join_code', case when v_owner then v_vendor.join_code end,
    'offers', coalesce((
      select jsonb_agg(jsonb_build_object('id', o.id, 'title', o.title, 'discount_label', o.discount_label, 'status', o.status,
                                          'starts_on', o.starts_on, 'ends_on', o.ends_on,
                                          'commission_pct', coalesce(o.commission_pct, v_vendor.commission_pct),
                                          'codes', (select count(*) from public.offer_claims c where c.offer_id = o.id and c.status <> 'cancelled'),
                                          'used', (select count(*) from public.offer_claims c where c.offer_id = o.id and c.status = 'redeemed'))
                       order by o.created_at desc)
      from public.offers o where o.vendor_id = p_vendor_id and o.status <> 'rejected'), '[]'::jsonb),
    'uses', coalesce((
      select jsonb_agg(u order by u->>'redeemed_at' desc) from (
        select jsonb_build_object('code', c.code, 'title', o.title, 'redeemed_at', c.redeemed_at, 'amount_egp', c.amount_egp,
                                  'commission_egp', c.commission_egp, 'collected', c.collected_at is not null,
                                  'by', coalesce(split_part(p.full_name, ' ', 1), case when c.confirmed_by = 'admin' then 'El Lamma' end)) as u
        from public.offer_claims c join public.offers o on o.id = c.offer_id
        left join public.profiles p on p.id = c.confirmed_user
        where o.vendor_id = p_vendor_id and c.status = 'redeemed'
        order by c.redeemed_at desc limit 50) s), '[]'::jsonb),
    'month', (
      select jsonb_build_object('used', count(*), 'sales', coalesce(sum(c.amount_egp), 0), 'commission', coalesce(sum(c.commission_egp), 0))
      from public.offer_claims c join public.offers o on o.id = c.offer_id
      where o.vendor_id = p_vendor_id and c.status = 'redeemed' and c.redeemed_at >= v_month_start),
    'owed_egp', coalesce((
      select sum(c.commission_egp) from public.offer_claims c join public.offers o on o.id = c.offer_id
      where o.vendor_id = p_vendor_id and c.status = 'redeemed' and c.collected_at is null), 0),
    'staff', case when v_owner then coalesce((
      select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'name', p.full_name, 'phone', p.phone, 'role', m.role, 'status', m.status)
                       order by m.status, m.created_at)
      from public.offer_vendor_members m join public.profiles p on p.id = m.user_id
      where m.vendor_id = p_vendor_id), '[]'::jsonb) end
  );
end $$;

-- Check a customer's code before taking the bill.
create or replace function public.merchant_check_code(p_vendor_id uuid, p_code text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  r record;
begin
  if not public.is_merchant_of(p_vendor_id) then raise exception 'not_allowed'; end if;
  select c.status, c.redeemed_at, o.title, o.discount_label, o.ends_on
  into r
  from public.offer_claims c join public.offers o on o.id = c.offer_id
  where c.code = upper(trim(p_code)) and o.vendor_id = p_vendor_id;
  if not found then return jsonb_build_object('found', false); end if;
  return jsonb_build_object(
    'found', true, 'status', r.status, 'title', r.title, 'discount_label', r.discount_label, 'redeemed_at', r.redeemed_at,
    'expired', r.ends_on is not null and r.ends_on < public.cairo_today()
  );
end $$;

-- Confirm a code with the bill after the discount. Returns the commission on it.
create or replace function public.merchant_redeem(p_vendor_id uuid, p_code text, p_amount numeric)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_claim_id uuid;
  v_ends date;
begin
  if not public.is_merchant_of(p_vendor_id) then raise exception 'not_allowed'; end if;
  if (select count(*) from public.offer_claims c join public.offers o on o.id = c.offer_id
      where o.vendor_id = p_vendor_id and c.redeemed_at > now() - interval '1 hour') >= 200 then
    raise exception 'too_many';
  end if;
  select c.id, o.ends_on into v_claim_id, v_ends
  from public.offer_claims c join public.offers o on o.id = c.offer_id
  where c.code = upper(trim(p_code)) and o.vendor_id = p_vendor_id;
  if v_claim_id is null then raise exception 'code_not_found'; end if;
  if v_ends is not null and v_ends < public.cairo_today() then raise exception 'offer_expired'; end if;

  perform public.redeem_offer_claim(v_claim_id, p_amount, 'vendor');
  update public.offer_claims set confirmed_user = auth.uid() where id = v_claim_id;
  return (select jsonb_build_object('amount_egp', amount_egp, 'commission_egp', commission_egp) from public.offer_claims where id = v_claim_id);
end $$;

-- An owner proposes an offer; a platform admin approves it and picks communities and commission.
create or replace function public.merchant_propose_offer(
  p_vendor_id uuid, p_title text, p_discount text, p_details text, p_terms text, p_ends_on date, p_max_per_member int
) returns uuid language plpgsql volatile security definer set search_path = public as $$
declare
  v_id uuid;
begin
  if not public.is_merchant_owner(p_vendor_id) or not public.is_merchant_of(p_vendor_id) then raise exception 'not_allowed'; end if;
  if (select count(*) from public.offers where vendor_id = p_vendor_id and status = 'pending') >= 5 then raise exception 'too_many'; end if;
  insert into public.offers (vendor_id, title, discount_label, details, terms, ends_on, max_per_member, status, proposed_by)
  values (p_vendor_id, trim(p_title), trim(p_discount), nullif(trim(p_details), ''), nullif(trim(p_terms), ''),
          case when p_ends_on >= public.cairo_today() then p_ends_on end, greatest(1, least(50, coalesce(p_max_per_member, 1))),
          'pending', auth.uid())
  returning id into v_id;
  return v_id;
end $$;

-- Owner: approve (or remove) a person who joined with the code.
create or replace function public.merchant_decide_staff(p_vendor_id uuid, p_user_id uuid, p_approve boolean)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.is_merchant_owner(p_vendor_id) then raise exception 'not_allowed'; end if;
  if p_user_id = auth.uid() then raise exception 'not_yourself'; end if;
  if p_approve then
    update public.offer_vendor_members set status = 'active', decided_by = auth.uid(), decided_at = now()
    where vendor_id = p_vendor_id and user_id = p_user_id and role = 'staff';
  else
    delete from public.offer_vendor_members where vendor_id = p_vendor_id and user_id = p_user_id and role = 'staff';
  end if;
end $$;

-- Owner or platform admin: a new join code (the old one stops working; people already on stay).
create or replace function public.merchant_new_join_code(p_vendor_id uuid)
returns text language plpgsql volatile security definer set search_path = public as $$
declare
  v_code text := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
begin
  if not (public.is_merchant_owner(p_vendor_id) or public.is_platform_admin()) then raise exception 'not_allowed'; end if;
  update public.offer_vendors set join_code = v_code where id = p_vendor_id;
  return v_code;
end $$;

-- ---------------------------------------------------------------------------
-- Platform admins
-- ---------------------------------------------------------------------------
-- Businesses and owners waiting for approval.
create or replace function public.merchant_requests()
returns table (vendor_id uuid, vendor_name text, vendor_status text, phone text, category text, address text,
               user_id uuid, person_name text, person_phone text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select v.id, v.name, v.status, v.phone, v.category, v.address, m.user_id, p.full_name, p.phone, m.created_at
  from public.offer_vendor_members m
  join public.offer_vendors v on v.id = m.vendor_id
  join public.profiles p on p.id = m.user_id
  where public.is_platform_admin() and m.role = 'owner' and (m.status = 'pending' or v.status = 'pending')
  order by m.created_at;
$$;

-- Approve or turn down a business owner (and the business, if it's new).
create or replace function public.admin_decide_merchant(p_vendor_id uuid, p_user_id uuid, p_approve boolean)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'Only platform admins can do this'; end if;
  if p_approve then
    update public.offer_vendor_members set status = 'active', decided_by = auth.uid(), decided_at = now()
    where vendor_id = p_vendor_id and user_id = p_user_id;
    update public.offer_vendors set status = 'approved' where id = p_vendor_id and status = 'pending';
  else
    delete from public.offer_vendor_members where vendor_id = p_vendor_id and user_id = p_user_id and role = 'owner';
    update public.offer_vendors set status = 'rejected' where id = p_vendor_id and status = 'pending';
  end if;
end $$;

-- Admin confirms by hand: record who.
create or replace function public.admin_redeem_offer_code(p_code text, p_amount numeric)
returns void language plpgsql volatile security definer set search_path = public as $$
declare
  v_claim_id uuid;
begin
  if not public.is_platform_admin() then raise exception 'Only platform admins can do this'; end if;
  select id into v_claim_id from public.offer_claims where code = upper(trim(p_code));
  if v_claim_id is null then raise exception 'code_not_found'; end if;
  perform public.redeem_offer_claim(v_claim_id, p_amount, 'admin');
  update public.offer_claims set confirmed_user = auth.uid() where id = v_claim_id;
end $$;

create or replace function public.admin_undo_offer_use(p_claim_id uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'Only platform admins can do this'; end if;
  update public.offer_claims
  set status = 'claimed', redeemed_at = null, amount_egp = null, commission_pct = null, commission_egp = null,
      confirmed_by = null, confirmed_user = null, collected_at = null
  where id = p_claim_id and status = 'redeemed';
  if not found then raise exception 'not_found'; end if;
  delete from public.notifications where offer_claim_id = p_claim_id and kind = 'offer_redeemed';
end $$;

-- ---------------------------------------------------------------------------
-- Rights
-- ---------------------------------------------------------------------------
revoke execute on function public.is_merchant_of(uuid), public.is_merchant_owner(uuid) from public, anon;
grant execute on function public.is_merchant_of(uuid), public.is_merchant_owner(uuid) to authenticated;
revoke execute on function public.register_merchant(text, text, text, text), public.join_merchant(text), public.my_merchants(),
  public.merchant_portal(uuid), public.merchant_check_code(uuid, text), public.merchant_redeem(uuid, text, numeric),
  public.merchant_propose_offer(uuid, text, text, text, text, date, int), public.merchant_decide_staff(uuid, uuid, boolean),
  public.merchant_new_join_code(uuid), public.merchant_requests(), public.admin_decide_merchant(uuid, uuid, boolean),
  public.admin_redeem_offer_code(text, numeric), public.admin_undo_offer_use(uuid)
  from public, anon;
grant execute on function public.register_merchant(text, text, text, text), public.join_merchant(text), public.my_merchants(),
  public.merchant_portal(uuid), public.merchant_check_code(uuid, text), public.merchant_redeem(uuid, text, numeric),
  public.merchant_propose_offer(uuid, text, text, text, text, date, int), public.merchant_decide_staff(uuid, uuid, boolean),
  public.merchant_new_join_code(uuid), public.merchant_requests(), public.admin_decide_merchant(uuid, uuid, boolean),
  public.admin_redeem_offer_code(text, numeric), public.admin_undo_offer_use(uuid)
  to authenticated;

notify pgrst, 'reload schema';
