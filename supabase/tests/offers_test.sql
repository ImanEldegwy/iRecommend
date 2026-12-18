-- Offers: run after rls_test.sql (uses its users and communities). Raises an exception on the first failed check.
\set ON_ERROR_STOP on
\set QUIET on

create or replace function pg_temp.act_as(uid text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid, false);
end $$;
create or replace function pg_temp.check(ok boolean, label text) returns void language plpgsql as $$
begin
  if ok is not true then raise exception 'FAIL: %', label; end if;
end $$;
create or replace function pg_temp.expect_error(sql text, label text, msg text default null) returns void language plpgsql as $$
begin
  begin
    execute sql;
  exception when others then
    if msg is not null and position(msg in sqlerrm) = 0 then raise exception 'FAIL (wrong error "%"): %', sqlerrm, label; end if;
    return;
  end;
  raise exception 'FAIL (expected an error): %', label;
end $$;

reset role;
-- A fresh member of Palm Compound, and a member of another community.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000f1', 'f1@example.com'),
  ('00000000-0000-0000-0000-0000000000f2', 'f2@example.com');
insert into public.communities (id, name, status, invite_code, created_by)
values ('c0000000-0000-0000-0000-0000000000f9', 'Other place', 'active', 'other99', '00000000-0000-0000-0000-00000000000a');
insert into public.profiles (id, full_name, phone, building, unit_number, role, status, consented_at, consent_version, current_community_id)
values ('00000000-0000-0000-0000-0000000000f1', 'Offer Fan', '01000000091', 'B1', '9', 'owner', 'verified', now(), '2026-12', 'c0000000-0000-0000-0000-000000000001'),
       ('00000000-0000-0000-0000-0000000000f2', 'Elsewhere', '01000000092', 'B1', '9', 'owner', 'verified', now(), '2026-12', 'c0000000-0000-0000-0000-0000000000f9');
insert into public.memberships (community_id, user_id, role, status, building, unit_number) values
  ('c0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000f1', 'member', 'verified', 'B1', '9'),
  ('c0000000-0000-0000-0000-0000000000f9', '00000000-0000-0000-0000-0000000000f2', 'member', 'verified', 'B1', '9');

set role authenticated;

-- Members can't add vendors or offers, or read vendors.
select pg_temp.act_as('00000000-0000-0000-0000-0000000000f1');
select pg_temp.expect_error($$insert into public.offer_vendors (name) values ('Sneaky')$$, 'member cannot add a vendor');
select pg_temp.check((select count(*) from public.offer_vendors) = 0, 'member reads no vendors');

-- The platform admin adds a vendor (10%) and two offers: one for Palm Compound only (15% commission), one for everyone.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
insert into public.offer_vendors (name, phone, commission_pct) values ('Cafe Nile', '+201000000777', 10);
select set_config('test.vendor', (select id::text from public.offer_vendors where name = 'Cafe Nile'), false);
select set_config('test.token', (select token from public.offer_vendors where name = 'Cafe Nile'), false);
insert into public.offers (vendor_id, title, discount_label, community_ids, commission_pct, max_per_member)
values (current_setting('test.vendor')::uuid, 'Palm breakfast', '20% off', array['c0000000-0000-0000-0000-000000000001'::uuid], 15, 2);
insert into public.offers (vendor_id, title, discount_label, max_total)
values (current_setting('test.vendor')::uuid, 'Coffee for all', '1 free coffee', 1);
select set_config('test.o1', (select id::text from public.offers where title = 'Palm breakfast'), false);
select set_config('test.o2', (select id::text from public.offers where title = 'Coffee for all'), false);
select pg_temp.check((select count(*) from public.offer_community_choices()) >= 2, 'admin lists communities for targeting');

-- Members see the offers for their community only.
select pg_temp.act_as('00000000-0000-0000-0000-0000000000f2');
select pg_temp.check((select count(*) from public.offers_for_me()) = 1, 'other community sees only the offer for everyone');
select pg_temp.expect_error($$select public.claim_offer(current_setting('test.o1')::uuid)$$, 'cannot claim another community''s offer', 'offer_unavailable');
select pg_temp.check((select count(*) from public.offer_community_choices()) = 0, 'members cannot list communities');

select pg_temp.act_as('00000000-0000-0000-0000-0000000000f1');
select pg_temp.check((select count(*) from public.offers_for_me()) = 2, 'Palm member sees both offers');
select pg_temp.check((select vendor_name from public.offers_for_me() where id = current_setting('test.o1')::uuid) = 'Cafe Nile', 'vendor name shown');
select set_config('test.code1', public.claim_offer(current_setting('test.o1')::uuid), false);
select pg_temp.check(current_setting('test.code1') ~ '^LM-[A-Z2-9]{5}$', 'code looks like LM-XXXXX');
select pg_temp.check(public.claim_offer(current_setting('test.o1')::uuid) = current_setting('test.code1'), 'claiming again gives the same unused code');
select pg_temp.check((select my_open_code from public.offers_for_me() where id = current_setting('test.o1')::uuid) = current_setting('test.code1'), 'open code shown on the offer');
select pg_temp.check((select count(*) from public.offer_claims) = 1, 'member reads own code');
select set_config('test.code2', public.claim_offer(current_setting('test.o2')::uuid), false);

-- The second member can't get the last coffee (max_total 1).
select pg_temp.act_as('00000000-0000-0000-0000-0000000000f2');
select pg_temp.check((select sold_out from public.offers_for_me() where id = current_setting('test.o2')::uuid), 'offer shows sold out');
select pg_temp.expect_error($$select public.claim_offer(current_setting('test.o2')::uuid)$$, 'sold out', 'sold_out');
select pg_temp.check((select count(*) from public.offer_claims) = 0, 'member cannot read others'' codes');
select pg_temp.expect_error($$select public.cancel_offer_code((select id from public.offer_claims limit 1))$$, 'cannot cancel others'' codes');

-- Signed out: the vendor link works, nothing else does.
reset role;
set role anon;
select pg_temp.act_as('');
select pg_temp.check((public.vendor_portal(current_setting('test.token'))->>'name') = 'Cafe Nile', 'vendor link opens');
select pg_temp.check(public.vendor_portal('not-a-real-token-not-a-real-token') is null, 'wrong link shows nothing');
select pg_temp.check((public.vendor_check_code(current_setting('test.token'), lower(current_setting('test.code1')))->>'title') = 'Palm breakfast', 'vendor checks a code (any case)');
select pg_temp.check((public.vendor_check_code(current_setting('test.token'), 'LM-ZZZZZ')->>'found') = 'false', 'unknown code not found');
select pg_temp.expect_error($$select public.vendor_redeem('wrong-token-wrong-token-wrong-token', current_setting('test.code1'), 100)$$, 'wrong link cannot confirm', 'invalid_link');
select pg_temp.expect_error($$select public.vendor_redeem(current_setting('test.token'), current_setting('test.code1'), 0)$$, 'amount must be positive', 'invalid_amount');
select pg_temp.check((public.vendor_redeem(current_setting('test.token'), current_setting('test.code1'), 1000)->>'commission_egp')::numeric = 150, '15% of 1000 = 150');
select pg_temp.expect_error($$select public.vendor_redeem(current_setting('test.token'), current_setting('test.code1'), 1000)$$, 'a code is used once', 'already_used');
select pg_temp.expect_error($$select public.claim_offer(current_setting('test.o1')::uuid)$$, 'anon cannot claim');
select pg_temp.expect_error($$select * from public.offers$$, 'anon cannot read offers');
select pg_temp.expect_error($$select public.admin_redeem_offer_code(current_setting('test.code2'), 50)$$, 'anon cannot confirm as admin');
select pg_temp.check((public.vendor_portal(current_setting('test.token'))->>'owed_egp')::numeric = 150, 'vendor sees what they owe');

-- The member is told, and can say they used it; then gets a second code (max 2 each).
reset role;
set role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000f1');
select pg_temp.check((select count(*) from public.notifications where kind = 'offer_redeemed') = 1, 'member notified of the use');
select pg_temp.check((select amount_egp from public.my_offer_codes() where code = current_setting('test.code1')) = 1000, 'member sees the bill');
select public.report_offer_use((select id from public.offer_claims where code = current_setting('test.code1')), true, 1000);
select set_config('test.code3', public.claim_offer(current_setting('test.o1')::uuid), false);
select pg_temp.check(current_setting('test.code3') <> current_setting('test.code1'), 'second use gets a new code');
-- Member says they used code3 but the vendor never confirmed it (leak to follow up).
select public.report_offer_use((select id from public.offer_claims where code = current_setting('test.code3')), true, 400);
select pg_temp.expect_error($$select public.admin_redeem_offer_code(current_setting('test.code3'), 400)$$, 'member cannot confirm as admin');
select pg_temp.expect_error($$select public.mark_offer_commission_collected(current_setting('test.vendor')::uuid)$$, 'member cannot mark collected');
-- The member still sees the offer title of a code they hold.
select pg_temp.check((select count(*) from public.offers where id = current_setting('test.o1')::uuid) = 1, 'member reads offer they hold');

-- The admin confirms code3 from a phone call, at the offer's rate; sees everything; marks commission collected.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select pg_temp.check((select count(*) from public.offer_claims where member_report = 'used' and status = 'claimed') = 1, 'dashboard finds the unconfirmed use');
select public.admin_redeem_offer_code(lower(current_setting('test.code3')), 400);
select pg_temp.check((select commission_egp from public.offer_claims where code = current_setting('test.code3')) = 60, 'admin confirm: 15% of 400');
select pg_temp.check((select confirmed_by from public.offer_claims where code = current_setting('test.code3')) = 'admin', 'marked as admin-confirmed');
select pg_temp.check(public.mark_offer_commission_collected(current_setting('test.vendor')::uuid) = 210, 'collected 150 + 60');
select pg_temp.check(public.mark_offer_commission_collected(current_setting('test.vendor')::uuid) = 0, 'nothing left to collect');
-- Undo a mistaken confirmation.
select public.admin_undo_offer_use((select id from public.offer_claims where code = current_setting('test.code3')));
select pg_temp.check((select status from public.offer_claims where code = current_setting('test.code3')) = 'claimed', 'undo puts the code back');
-- Coffee uses the vendor's 10%.
select public.admin_redeem_offer_code(current_setting('test.code2'), 80);
select pg_temp.check((select commission_egp from public.offer_claims where code = current_setting('test.code2')) = 8, 'vendor default rate 10%');
-- A new link stops the old one.
select public.reset_vendor_link(current_setting('test.vendor')::uuid);
select pg_temp.check(public.vendor_portal(current_setting('test.token')) is null, 'old link stops working');

-- Paused offers disappear for members and can't be claimed.
update public.offers set status = 'paused' where id = current_setting('test.o1')::uuid;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000f2');
select pg_temp.check((select count(*) from public.offers_for_me()) = 1, 'paused offer hidden (sold-out one still listed)');

reset role;
\echo OFFER CHECKS PASSED
