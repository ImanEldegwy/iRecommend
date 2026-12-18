-- Offers (عروض) from vendors, with a record of every time an offer is used, so El Lamma can charge the vendor
-- a percentage of each bill.
--
-- How an offer is used:
--   1. A member opens Offers and taps "Get my code". They get a short code (e.g. LM-7K3QX) that belongs to them.
--   2. At the shop, the member shows the code before paying.
--   3. The vendor opens their private link (/v/<token>, no account needed), types the code and the bill
--      amount, and confirms. The code is marked used, and the commission is worked out from that offer's rate.
--      A platform admin can confirm a code too (for a vendor who calls or sends WhatsApp instead).
--   4. The member is told their code was used, with the bill amount. They can also say "I used it" (with the
--      amount) or "I didn't use it", which is how the dashboard spots uses a vendor did not confirm.
--
-- Platform admins (profiles.role = 'admin') add vendors and offers, see every code and use, and mark
-- commission as collected. Vendors only ever see their own offers and uses, through their private link.
-- Apply live after the code is merged and deployed.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.offer_vendors (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 100),
  phone text check (phone is null or phone ~ '^\+?[0-9]{8,15}$'),
  -- Optional link to the recommended provider, when the vendor is one.
  provider_id uuid references public.providers (id) on delete set null,
  -- Default commission for the vendor's offers (an offer can set its own).
  commission_pct numeric(5, 2) not null default 10 check (commission_pct >= 0 and commission_pct <= 100),
  -- The secret in the vendor's private link. Anyone with it can confirm codes for this vendor.
  token text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  notes text check (notes is null or char_length(notes) <= 500),
  active boolean not null default true,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.offers (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.offer_vendors (id) on delete cascade,
  title text not null check (char_length(title) between 3 and 120),
  -- The headline shown on the card, e.g. "15% off" or "خصم ١٥٪".
  discount_label text not null check (char_length(discount_label) between 1 and 40),
  details text check (details is null or char_length(details) <= 1000),
  terms text check (terms is null or char_length(terms) <= 500),
  -- Communities that see the offer. Empty = every community.
  community_ids uuid[] not null default '{}',
  starts_on date not null default (now() at time zone 'Africa/Cairo')::date,
  ends_on date,
  -- Null = the vendor's rate.
  commission_pct numeric(5, 2) check (commission_pct is null or (commission_pct >= 0 and commission_pct <= 100)),
  max_per_member int not null default 1 check (max_per_member between 1 and 50),
  -- Most codes that can be handed out in all (null = no limit).
  max_total int check (max_total is null or max_total >= 1),
  status text not null default 'active' check (status in ('active', 'paused', 'ended')),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  check (ends_on is null or ends_on >= starts_on)
);
create index offers_vendor_idx on public.offers (vendor_id);

-- One row per code handed to a member. When it is used, it carries the bill and the commission.
create table public.offer_claims (
  id uuid primary key default gen_random_uuid(),
  offer_id uuid not null references public.offers (id) on delete cascade,
  -- Set null if the member deletes their account, so the vendor's record stays complete.
  user_id uuid references public.profiles (id) on delete set null,
  community_id uuid references public.communities (id) on delete set null,
  code text not null unique,
  status text not null default 'claimed' check (status in ('claimed', 'redeemed', 'cancelled')),
  claimed_at timestamptz not null default now(),
  redeemed_at timestamptz,
  amount_egp numeric(12, 2) check (amount_egp is null or amount_egp > 0),
  commission_pct numeric(5, 2),
  commission_egp numeric(12, 2),
  confirmed_by text check (confirmed_by is null or confirmed_by in ('vendor', 'admin')),
  -- What the member says happened (a cross-check on the vendor).
  member_report text check (member_report is null or member_report in ('used', 'not_used')),
  member_amount_egp numeric(12, 2) check (member_amount_egp is null or member_amount_egp > 0),
  member_reported_at timestamptz,
  -- When the commission on this use was collected from the vendor.
  collected_at timestamptz,
  check (status <> 'redeemed' or (redeemed_at is not null and amount_egp is not null and commission_egp is not null))
);
create index offer_claims_offer_idx on public.offer_claims (offer_id, status);
create index offer_claims_user_idx on public.offer_claims (user_id);

-- Members hear when their code is used.
alter table public.notifications add column if not exists offer_claim_id uuid references public.offer_claims (id) on delete cascade;
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('new_question', 'new_answer', 'event_invite', 'best_answer',
                  'listing_booking', 'booking_accepted', 'booking_declined', 'booking_cancelled', 'offer_redeemed'));
alter table public.notifications drop constraint if exists notifications_target_check;
alter table public.notifications add constraint notifications_target_check
  check (question_id is not null or event_id is not null or listing_id is not null or offer_claim_id is not null);
create index if not exists notifications_offer_claim_idx on public.notifications (offer_claim_id) where offer_claim_id is not null;

-- ---------------------------------------------------------------------------
-- Who sees what
-- ---------------------------------------------------------------------------
-- Today in Cairo: offers start and end on Cairo dates.
create or replace function public.cairo_today()
returns date language sql stable set search_path = public as $$
  select (now() at time zone 'Africa/Cairo')::date;
$$;

-- An offer a member of the open community can get a code for right now.
create or replace function public.offer_is_live(o public.offers)
returns boolean language sql stable security definer set search_path = public as $$
  select o.status = 'active'
     and o.starts_on <= public.cairo_today()
     and (o.ends_on is null or o.ends_on >= public.cairo_today())
     and public.current_community() is not null
     and (cardinality(o.community_ids) = 0 or public.current_community() = any (o.community_ids))
     and exists (select 1 from public.offer_vendors v where v.id = o.vendor_id and v.active);
$$;

alter table public.offer_vendors enable row level security;
alter table public.offers enable row level security;
alter table public.offer_claims enable row level security;

-- Vendors (and their secret links) are for platform admins only.
create policy offer_vendors_admin on public.offer_vendors for all
  using (public.is_platform_admin()) with check (public.is_platform_admin());

-- Members read live offers for their open community, and any offer they hold a code for.
create policy offers_select on public.offers for select using (
  public.is_platform_admin()
  or public.offer_is_live(offers)
  or exists (select 1 from public.offer_claims c where c.offer_id = offers.id and c.user_id = auth.uid())
);
create policy offers_admin_insert on public.offers for insert with check (public.is_platform_admin());
create policy offers_admin_update on public.offers for update using (public.is_platform_admin()) with check (public.is_platform_admin());
create policy offers_admin_delete on public.offers for delete using (public.is_platform_admin());

-- Members read their own codes; platform admins read all. Every change goes through the functions below.
create policy offer_claims_select on public.offer_claims for select using (user_id = auth.uid() or public.is_platform_admin());

revoke all on public.offer_vendors, public.offers, public.offer_claims from public, anon, authenticated;
grant select, insert, update, delete on public.offer_vendors, public.offers to authenticated;
grant select on public.offer_claims to authenticated;

-- ---------------------------------------------------------------------------
-- Members
-- ---------------------------------------------------------------------------
-- A short code that is easy to read out: no 0/O, 1/I/L.
create or replace function public.new_offer_code()
returns text language plpgsql volatile set search_path = public as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_bytes bytea;
  v_code text;
begin
  loop
    v_bytes := uuid_send(gen_random_uuid());
    v_code := 'LM-';
    for i in 0..4 loop
      v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, i) % length(v_alphabet)) + 1, 1);
    end loop;
    exit when not exists (select 1 from public.offer_claims where code = v_code);
  end loop;
  return v_code;
end $$;

-- Live offers for the open community, with the vendor's name and how many codes I hold.
create or replace function public.offers_for_me()
returns table (
  id uuid, title text, discount_label text, details text, terms text, starts_on date, ends_on date,
  max_per_member int, vendor_name text, vendor_phone text, my_codes int, my_open_code text, sold_out boolean
)
language sql stable security definer set search_path = public as $$
  select o.id, o.title, o.discount_label, o.details, o.terms, o.starts_on, o.ends_on, o.max_per_member,
         v.name, v.phone,
         (select count(*)::int from public.offer_claims c where c.offer_id = o.id and c.user_id = auth.uid() and c.status <> 'cancelled'),
         (select c.code from public.offer_claims c where c.offer_id = o.id and c.user_id = auth.uid() and c.status = 'claimed'
           order by c.claimed_at desc limit 1),
         o.max_total is not null
           and (select count(*) from public.offer_claims c where c.offer_id = o.id and c.status <> 'cancelled') >= o.max_total
  from public.offers o
  join public.offer_vendors v on v.id = o.vendor_id
  where public.offer_is_live(o)
  order by o.created_at desc;
$$;

-- My codes, newest first, with the offer and vendor names.
create or replace function public.my_offer_codes()
returns table (
  id uuid, offer_id uuid, code text, status text, claimed_at timestamptz, redeemed_at timestamptz, amount_egp numeric,
  member_report text, member_amount_egp numeric, title text, discount_label text, ends_on date, vendor_name text
)
language sql stable security definer set search_path = public as $$
  select c.id, c.offer_id, c.code, c.status, c.claimed_at, c.redeemed_at, c.amount_egp,
         c.member_report, c.member_amount_egp, o.title, o.discount_label, o.ends_on, v.name
  from public.offer_claims c
  join public.offers o on o.id = c.offer_id
  join public.offer_vendors v on v.id = o.vendor_id
  where c.user_id = auth.uid()
  order by c.claimed_at desc
  limit 100;
$$;

-- Get a code for an offer. Gives back the code I already hold if it's still unused.
create or replace function public.claim_offer(p_offer_id uuid)
returns text language plpgsql volatile security definer set search_path = public as $$
declare
  v_offer public.offers;
  v_code text;
begin
  if auth.uid() is null or public.current_community() is null then raise exception 'not_member'; end if;
  select * into v_offer from public.offers where id = p_offer_id for update;
  if not found or not public.offer_is_live(v_offer) then raise exception 'offer_unavailable'; end if;

  select code into v_code from public.offer_claims
  where offer_id = p_offer_id and user_id = auth.uid() and status = 'claimed'
  order by claimed_at desc limit 1;
  if v_code is not null then return v_code; end if;

  if (select count(*) from public.offer_claims where offer_id = p_offer_id and user_id = auth.uid() and status <> 'cancelled')
     >= v_offer.max_per_member then
    raise exception 'limit_reached';
  end if;
  if v_offer.max_total is not null
     and (select count(*) from public.offer_claims where offer_id = p_offer_id and status <> 'cancelled') >= v_offer.max_total then
    raise exception 'sold_out';
  end if;

  v_code := public.new_offer_code();
  insert into public.offer_claims (offer_id, user_id, community_id, code)
  values (p_offer_id, auth.uid(), public.current_community(), v_code);
  return v_code;
end $$;

-- Give back an unused code (frees it for another member when codes are limited).
create or replace function public.cancel_offer_code(p_claim_id uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  update public.offer_claims set status = 'cancelled'
  where id = p_claim_id and user_id = auth.uid() and status = 'claimed';
  if not found then raise exception 'not_found'; end if;
end $$;

-- The member says whether they used the code (and what the bill was). Does not change who confirmed it.
create or replace function public.report_offer_use(p_claim_id uuid, p_used boolean, p_amount numeric)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  if p_used and p_amount is not null and (p_amount <= 0 or p_amount > 10000000) then raise exception 'invalid_amount'; end if;
  update public.offer_claims
  set member_report = case when p_used then 'used' else 'not_used' end,
      member_amount_egp = case when p_used then p_amount end,
      member_reported_at = now()
  where id = p_claim_id and user_id = auth.uid() and status <> 'cancelled';
  if not found then raise exception 'not_found'; end if;
end $$;

-- ---------------------------------------------------------------------------
-- Confirming a use (vendor link or platform admin)
-- ---------------------------------------------------------------------------
-- Marks the code used, works out the commission and tells the member. Internal: callers check who may do it.
create or replace function public.redeem_offer_claim(p_claim_id uuid, p_amount numeric, p_by text)
returns void language plpgsql volatile security definer set search_path = public as $$
declare
  v_claim public.offer_claims;
  v_pct numeric;
begin
  if p_amount is null or p_amount <= 0 or p_amount > 10000000 then raise exception 'invalid_amount'; end if;
  select * into v_claim from public.offer_claims where id = p_claim_id for update;
  if not found then raise exception 'code_not_found'; end if;
  if v_claim.status = 'redeemed' then raise exception 'already_used'; end if;
  if v_claim.status = 'cancelled' then raise exception 'code_cancelled'; end if;

  select coalesce(o.commission_pct, v.commission_pct) into v_pct
  from public.offers o join public.offer_vendors v on v.id = o.vendor_id
  where o.id = v_claim.offer_id;

  update public.offer_claims
  set status = 'redeemed', redeemed_at = now(), amount_egp = round(p_amount, 2), commission_pct = v_pct,
      commission_egp = round(p_amount * v_pct / 100, 2), confirmed_by = p_by
  where id = p_claim_id;

  if v_claim.user_id is not null and v_claim.community_id is not null then
    insert into public.notifications (user_id, kind, offer_claim_id, community_id)
    values (v_claim.user_id, 'offer_redeemed', p_claim_id, v_claim.community_id);
  end if;
end $$;

-- What the vendor's link shows: their name, live offers, recent uses and what they owe.
create or replace function public.vendor_portal(p_token text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_vendor public.offer_vendors;
begin
  select * into v_vendor from public.offer_vendors where token = p_token and active;
  if not found or p_token is null or length(p_token) < 32 then return null; end if;
  return jsonb_build_object(
    'name', v_vendor.name,
    'offers', coalesce((
      select jsonb_agg(jsonb_build_object('title', o.title, 'discount_label', o.discount_label, 'ends_on', o.ends_on,
                                          'commission_pct', coalesce(o.commission_pct, v_vendor.commission_pct))
                       order by o.created_at desc)
      from public.offers o where o.vendor_id = v_vendor.id and o.status = 'active'
        and (o.ends_on is null or o.ends_on >= public.cairo_today())), '[]'::jsonb),
    'uses', coalesce((
      select jsonb_agg(u order by u->>'redeemed_at' desc) from (
        select jsonb_build_object('code', c.code, 'title', o.title, 'redeemed_at', c.redeemed_at, 'amount_egp', c.amount_egp,
                                  'commission_egp', c.commission_egp, 'collected', c.collected_at is not null) as u
        from public.offer_claims c join public.offers o on o.id = c.offer_id
        where o.vendor_id = v_vendor.id and c.status = 'redeemed'
        order by c.redeemed_at desc limit 30) s), '[]'::jsonb),
    'owed_egp', coalesce((
      select sum(c.commission_egp) from public.offer_claims c join public.offers o on o.id = c.offer_id
      where o.vendor_id = v_vendor.id and c.status = 'redeemed' and c.collected_at is null), 0)
  );
end $$;

-- The vendor checks a code before taking the bill: which offer it is for, and whether it can still be used.
create or replace function public.vendor_check_code(p_token text, p_code text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_vendor_id uuid;
  r record;
begin
  select id into v_vendor_id from public.offer_vendors where token = p_token and active;
  if v_vendor_id is null or length(p_token) < 32 then raise exception 'invalid_link'; end if;
  select c.status, c.redeemed_at, c.amount_egp, o.title, o.discount_label, o.ends_on, o.status as offer_status
  into r
  from public.offer_claims c join public.offers o on o.id = c.offer_id
  where c.code = upper(trim(p_code)) and o.vendor_id = v_vendor_id;
  if not found then return jsonb_build_object('found', false); end if;
  return jsonb_build_object(
    'found', true, 'status', r.status, 'title', r.title, 'discount_label', r.discount_label,
    'redeemed_at', r.redeemed_at, 'amount_egp', r.amount_egp,
    'expired', r.ends_on is not null and r.ends_on < public.cairo_today()
  );
end $$;

-- The vendor confirms a code with the bill amount (after the discount). Returns the commission on it.
create or replace function public.vendor_redeem(p_token text, p_code text, p_amount numeric)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_vendor_id uuid;
  v_claim_id uuid;
  v_ends date;
  v_recent int;
begin
  select id into v_vendor_id from public.offer_vendors where token = p_token and active;
  if v_vendor_id is null or length(p_token) < 32 then raise exception 'invalid_link'; end if;
  -- A link confirms at most 200 codes an hour (stops a leaked link being used to try codes at speed).
  select count(*) into v_recent from public.offer_claims c join public.offers o on o.id = c.offer_id
  where o.vendor_id = v_vendor_id and c.redeemed_at > now() - interval '1 hour';
  if v_recent >= 200 then raise exception 'too_many'; end if;

  select c.id, o.ends_on into v_claim_id, v_ends
  from public.offer_claims c join public.offers o on o.id = c.offer_id
  where c.code = upper(trim(p_code)) and o.vendor_id = v_vendor_id;
  if v_claim_id is null then raise exception 'code_not_found'; end if;
  if v_ends is not null and v_ends < public.cairo_today() then raise exception 'offer_expired'; end if;

  perform public.redeem_offer_claim(v_claim_id, p_amount, 'vendor');
  return (select jsonb_build_object('amount_egp', amount_egp, 'commission_egp', commission_egp) from public.offer_claims where id = v_claim_id);
end $$;

-- ---------------------------------------------------------------------------
-- Platform admins
-- ---------------------------------------------------------------------------
-- Confirm a use by code (vendor called or sent WhatsApp). Works after the offer has ended too.
create or replace function public.admin_redeem_offer_code(p_code text, p_amount numeric)
returns void language plpgsql volatile security definer set search_path = public as $$
declare
  v_claim_id uuid;
begin
  if not public.is_platform_admin() then raise exception 'Only platform admins can do this'; end if;
  select id into v_claim_id from public.offer_claims where code = upper(trim(p_code));
  if v_claim_id is null then raise exception 'code_not_found'; end if;
  perform public.redeem_offer_claim(v_claim_id, p_amount, 'admin');
end $$;

-- Undo a use confirmed by mistake: the code goes back to unused and the commission is dropped.
create or replace function public.admin_undo_offer_use(p_claim_id uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'Only platform admins can do this'; end if;
  update public.offer_claims
  set status = 'claimed', redeemed_at = null, amount_egp = null, commission_pct = null, commission_egp = null,
      confirmed_by = null, collected_at = null
  where id = p_claim_id and status = 'redeemed';
  if not found then raise exception 'not_found'; end if;
  delete from public.notifications where offer_claim_id = p_claim_id and kind = 'offer_redeemed';
end $$;

-- Mark every uncollected commission of a vendor as collected (they paid). Returns the amount marked.
create or replace function public.mark_offer_commission_collected(p_vendor_id uuid)
returns numeric language plpgsql volatile security definer set search_path = public as $$
declare
  v_total numeric;
begin
  if not public.is_platform_admin() then raise exception 'Only platform admins can do this'; end if;
  with marked as (
    update public.offer_claims c set collected_at = now()
    from public.offers o
    where o.id = c.offer_id and o.vendor_id = p_vendor_id and c.status = 'redeemed' and c.collected_at is null
    returning c.commission_egp
  )
  select coalesce(sum(commission_egp), 0) into v_total from marked;
  return v_total;
end $$;

-- A new secret link for a vendor (the old one stops working).
create or replace function public.reset_vendor_link(p_vendor_id uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'Only platform admins can do this'; end if;
  update public.offer_vendors set token = replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') where id = p_vendor_id;
end $$;

-- Every community, for choosing where an offer shows (communities is closed to direct reads).
create or replace function public.offer_community_choices()
returns table (id uuid, name text, kind text)
language sql stable security definer set search_path = public as $$
  select c.id, c.name, c.kind from public.communities c
  where public.is_platform_admin() and c.status = 'active'
  order by c.name;
$$;

-- ---------------------------------------------------------------------------
-- Rights
-- ---------------------------------------------------------------------------
revoke execute on function public.offer_is_live(public.offers) from public, anon;
revoke execute on function public.new_offer_code() from public, anon, authenticated;
revoke execute on function public.redeem_offer_claim(uuid, numeric, text) from public, anon, authenticated;
revoke execute on function public.offers_for_me() from public, anon;
revoke execute on function public.my_offer_codes() from public, anon;
revoke execute on function public.claim_offer(uuid) from public, anon;
revoke execute on function public.cancel_offer_code(uuid) from public, anon;
revoke execute on function public.report_offer_use(uuid, boolean, numeric) from public, anon;
revoke execute on function public.admin_redeem_offer_code(text, numeric) from public, anon;
revoke execute on function public.admin_undo_offer_use(uuid) from public, anon;
revoke execute on function public.mark_offer_commission_collected(uuid) from public, anon;
revoke execute on function public.reset_vendor_link(uuid) from public, anon;
revoke execute on function public.offer_community_choices() from public, anon;
grant execute on function public.offer_is_live(public.offers) to authenticated;
grant execute on function public.offers_for_me(), public.my_offer_codes(), public.claim_offer(uuid),
  public.cancel_offer_code(uuid), public.report_offer_use(uuid, boolean, numeric),
  public.admin_redeem_offer_code(text, numeric), public.admin_undo_offer_use(uuid),
  public.mark_offer_commission_collected(uuid), public.reset_vendor_link(uuid), public.offer_community_choices()
  to authenticated;
-- The vendor's link works without signing in.
revoke execute on function public.vendor_portal(text), public.vendor_check_code(text, text), public.vendor_redeem(text, text, numeric) from public;
grant execute on function public.vendor_portal(text), public.vendor_check_code(text, text), public.vendor_redeem(text, text, numeric) to anon, authenticated;
grant execute on function public.cairo_today() to anon, authenticated;

notify pgrst, 'reload schema';
