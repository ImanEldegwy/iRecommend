-- Run after stub_supabase.sql and the migrations. Raises an exception on the first failed check.
\set ON_ERROR_STOP on
\set QUIET on

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'admin@example.com'),
  ('00000000-0000-0000-0000-000000000001', 'a@example.com'),
  ('00000000-0000-0000-0000-000000000002', 'b@example.com'),
  ('00000000-0000-0000-0000-000000000003', 'c@example.com'),
  ('00000000-0000-0000-0000-000000000004', 'd@example.com');

-- First admin is created by hand, as documented in the README.
insert into public.profiles (id, full_name, phone, building, unit_number, role, status)
values ('00000000-0000-0000-0000-00000000000a', 'Admin', '01000000000', 'B1', '1', 'admin', 'verified');

create or replace function pg_temp.act_as(uid text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid, false);
end $$;

create or replace function pg_temp.expect_error(sql text, label text) returns void language plpgsql as $$
begin
  execute sql;
  raise exception 'FAIL (expected an error): %', label;
exception when others then
  if sqlerrm like 'FAIL%' then raise; end if;
  raise notice 'ok  %  (%)', label, sqlerrm;
end $$;

create or replace function pg_temp.check(cond boolean, label text) returns void language plpgsql as $$
begin
  if not cond then raise exception 'FAIL: %', label; end if;
  raise notice 'ok  %', label;
end $$;

set role authenticated;

-- 1. Owners sign up as pending
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
insert into public.profiles (id, full_name, phone, building, unit_number) values (auth.uid(), 'Owner A', '01111111111', 'B7', '12');
insert into public.verification_requests (profile_id) values (auth.uid());
select pg_temp.expect_error($$insert into public.profiles (id, full_name, phone, building, unit_number, status)
  values ('00000000-0000-0000-0000-000000000002', 'X', '01111111111', 'B7', '12', 'verified')$$, 'cannot sign up someone else or as verified');
select pg_temp.expect_error($$update public.profiles set status = 'verified' where id = auth.uid()$$, 'owner cannot verify themselves');
select pg_temp.expect_error($$update public.profiles set role = 'admin' where id = auth.uid()$$, 'owner cannot make themselves admin');
select pg_temp.check((select count(*) from public.workers) = 0, 'pending owner sees no workers');
select pg_temp.expect_error($$insert into public.workers (name, phone) values ('Ahmed', '01222222222')$$, 'pending owner cannot add a worker');
select pg_temp.expect_error($$select public.decide_owner(auth.uid(), true)$$, 'owner cannot approve themselves');

select pg_temp.act_as('00000000-0000-0000-0000-000000000002');
insert into public.profiles (id, full_name, phone, building, unit_number) values (auth.uid(), 'Owner B', '01111111112', 'B7', '12');
select pg_temp.act_as('00000000-0000-0000-0000-000000000003');
insert into public.profiles (id, full_name, phone, building, unit_number) values (auth.uid(), 'Owner C', '01111111113', 'B7', '12');
select pg_temp.act_as('00000000-0000-0000-0000-000000000004');
insert into public.profiles (id, full_name, phone, building, unit_number) values (auth.uid(), 'Owner D', '01111111114', 'B9', '3');

-- 2. One admin approval is enough; max 2 accounts per unit
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select public.decide_owner('00000000-0000-0000-0000-000000000001', true);
select public.decide_owner('00000000-0000-0000-0000-000000000002', true);
select pg_temp.expect_error($$select public.decide_owner('00000000-0000-0000-0000-000000000003', true)$$, 'third account on one unit is refused');
select public.decide_owner('00000000-0000-0000-0000-000000000004', true);
select pg_temp.check((select status from public.profiles where id = '00000000-0000-0000-0000-000000000001') = 'verified', 'approved owner is verified');
select pg_temp.check((select count(*) from public.audit_log) = 3, 'approvals are logged');

-- 3. Verified owners add workers and reviews
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select pg_temp.expect_error($$update public.profiles set building = 'B8' where id = auth.uid()$$, 'verified owner cannot move units');
insert into public.workers (id, name, phone) values ('10000000-0000-0000-0000-000000000001', 'Ahmed the plumber', '01222222222');
insert into public.worker_trades values ('10000000-0000-0000-0000-000000000001', 1);
select pg_temp.expect_error($$insert into public.workers (name, phone) values ('Copy', '01222222222')$$, 'duplicate worker phone is refused');

-- Owner A posts five 5-star reviews, owner B posts one 1-star review
insert into public.reviews (worker_id, trade_id, job_date, rating_quality, rating_price, rating_punctuality, rating_cleanliness,
  rating_overall, price_level, amount_egp, description, would_hire_again)
select '10000000-0000-0000-0000-000000000001', 1, current_date - g, 5, 5, 5, 5, 5, 'mid', 1000 * g,
  'Fixed the kitchen sink and the bathroom pipes, very tidy work.', true
from generate_series(1, 5) g;
select pg_temp.expect_error($$insert into public.reviews (worker_id, author_id, trade_id, job_date, rating_quality, rating_price,
  rating_punctuality, rating_cleanliness, rating_overall, price_level, description, would_hire_again)
  values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', 1, current_date, 5,5,5,5,5, 'mid',
  'Pretending to be my neighbour in this review text here.', true)$$, 'cannot post as someone else');
select pg_temp.expect_error($$select amount_egp from public.reviews$$, 'amount paid is not readable per review');
select pg_temp.expect_error($$update public.reviews set status = 'hidden'$$, 'author cannot change review status');
update public.reviews set description = description || ' Edited.' where id = (select id from public.reviews limit 1);
select pg_temp.check((select count(*) from public.review_edits) = 1, 'edit history is kept');

select pg_temp.act_as('00000000-0000-0000-0000-000000000002');
insert into public.reviews (worker_id, trade_id, job_date, rating_quality, rating_price, rating_punctuality, rating_cleanliness,
  rating_overall, price_level, amount_egp, description, would_hire_again)
values ('10000000-0000-0000-0000-000000000001', 1, current_date, 1, 1, 1, 1, 1, 'premium', 3000,
  'Came late, left a mess and the leak came back a week later.', false);

-- 3b. New reviews wait for an admin
select pg_temp.check((select count(*) from public.reviews where status = 'pending') = 1, 'author sees own review as waiting');
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select pg_temp.check((select count(*) from public.reviews) = 5, 'owner A sees only their own waiting reviews');
insert into public.review_photos (review_id, path, sha256)
values ((select id from public.reviews limit 1), '00000000-0000-0000-0000-000000000001/p1.jpg', repeat('a', 64));
select pg_temp.check(coalesce((select review_count from public.worker_trade_stats), 0) = 0, 'waiting reviews are not in the stats');
select pg_temp.expect_error($$insert into public.reviews (worker_id, trade_id, job_date, rating_quality, rating_price, rating_punctuality,
  rating_cleanliness, rating_overall, price_level, description, would_hire_again, status)
  values ('10000000-0000-0000-0000-000000000001', 1, current_date, 5,5,5,5,5, 'mid',
  'Trying to skip the approval queue with this review.', true, 'visible')$$, 'owner cannot publish without approval');
select pg_temp.expect_error($$select public.decide_review((select id from public.reviews limit 1), true)$$, 'owner cannot approve reviews');
select pg_temp.expect_error($$select * from public.list_pending_reviews()$$, 'owner cannot list waiting reviews');
select pg_temp.act_as('00000000-0000-0000-0000-000000000004');
select pg_temp.check((select count(*) from public.reviews) = 0, 'other owners cannot see waiting reviews');
select pg_temp.check((select count(*) from public.review_photos) = 0, 'other owners cannot see photos of waiting reviews');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select pg_temp.check((select count(*) from public.list_pending_reviews()) = 6, 'admin lists 6 waiting reviews');
select pg_temp.check((select amount_egp from public.list_pending_reviews() where author_name = 'Owner B') = 3000, 'admin sees amount while checking');
select pg_temp.check((select count(*) from public.list_pending_reviews() where cardinality(photo_paths) = 1) = 1, 'admin sees the photos');
select public.decide_review(id, true) from public.list_pending_reviews();
select pg_temp.check((select count(*) from public.reviews where status = 'visible') = 6, 'approved reviews are published');
select pg_temp.expect_error($$select public.decide_review((select id from public.reviews limit 1), false)$$, 'a decided review cannot be decided twice');
select pg_temp.check((select count(*) from public.audit_log where action = 'approve_review') = 6, 'review approvals are logged');
select pg_temp.act_as('00000000-0000-0000-0000-000000000004');
select pg_temp.check((select count(*) from public.review_photos) = 1, 'photos show once the review is approved');

-- 4. Rating math: each owner counts once
select pg_temp.check((select overall from public.worker_trade_stats) = 3.00, 'overall = average of owner averages (5 and 1 -> 3)');
select pg_temp.check((select reviewer_count from public.worker_trade_stats) = 2, 'reviewer count = distinct owners');
select pg_temp.check((select review_count from public.worker_trade_stats) = 6, 'review count = all reviews');
select pg_temp.check((select hire_again_pct from public.worker_trade_stats) = 50, 'hire-again share per owner');
select pg_temp.check((select typical_amount_egp from public.worker_trade_stats) = 3000, 'typical amount = median of 6 amounts');

-- 4b. An author's edit goes back for approval; a rejection carries a note
select pg_temp.act_as('00000000-0000-0000-0000-000000000002');
update public.reviews set description = description || ' Update: fixed now.' where author_id = auth.uid();
select pg_temp.check((select status from public.reviews where author_id = auth.uid()) = 'pending', 'edited review waits for approval again');
select pg_temp.check((select reviewer_count from public.worker_trade_stats) = 1, 'stats drop the edited review until approved');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select public.decide_review((select id from public.reviews where author_id = '00000000-0000-0000-0000-000000000002'), false, 'Please remove the phone number');
select pg_temp.act_as('00000000-0000-0000-0000-000000000002');
select pg_temp.check((select moderation_note from public.reviews where author_id = auth.uid()) = 'Please remove the phone number', 'author reads why it was not approved');
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select pg_temp.check((select count(*) from public.reviews where author_id = '00000000-0000-0000-0000-000000000002') = 0, 'rejected review stays hidden from others');

-- 5. Rejected and pending owners see nothing
select pg_temp.act_as('00000000-0000-0000-0000-000000000003');
select pg_temp.check((select count(*) from public.worker_trade_stats) = 0, 'unverified owner sees no stats');
select pg_temp.check((select count(*) from public.reviews) = 0, 'unverified owner sees no reviews');


-- 6. Privacy of owners' phone and unit
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select pg_temp.expect_error($$select phone from public.profiles$$, 'owners cannot read phone numbers');
select pg_temp.expect_error($$select unit_number from public.profiles$$, 'owners cannot read unit numbers');
select pg_temp.check((select count(*) from public.profiles where status = 'verified') = 4, 'verified owner sees verified neighbors (admin, A, B, D)');
select pg_temp.check((select phone from public.my_profile()) = '01111111111', 'owner reads own phone via my_profile()');
select pg_temp.expect_error($$select * from public.list_pending_owners()$$, 'owners cannot list pending owners');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select pg_temp.check((select count(*) from public.list_pending_owners()) = 1, 'admin lists the one pending owner');

-- 7. Only the overall rating is required; blank details don't drag averages down
set role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-000000000004');
insert into public.reviews (worker_id, trade_id, job_date, rating_overall, price_level, description, would_hire_again)
values ('10000000-0000-0000-0000-000000000001', 1, current_date, 1, 'budget', 'Only gave the overall stars, skipped the details.', false);
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select public.decide_review(id, true) from public.list_pending_reviews() where author_name = 'Owner D';
select pg_temp.check((select overall from public.worker_trade_stats) = 3.00, 'overall counts the review with only overall stars (5 and 1 -> 3)');
select pg_temp.check((select quality from public.worker_trade_stats) = 5.00, 'blank quality ratings are ignored, not counted as zero');

-- 8. Ask the neighbors
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
insert into public.questions (id, trade_id, title, body) values
  ('20000000-0000-0000-0000-000000000001', 7, 'Anyone know a good AC technician?', 'My split unit is leaking water.');
select pg_temp.expect_error($$insert into public.questions (title, author_id) values ('Posting as my neighbour', '00000000-0000-0000-0000-000000000002')$$, 'cannot ask as someone else');
select pg_temp.act_as('00000000-0000-0000-0000-000000000004');
insert into public.answers (question_id, body, worker_id) values
  ('20000000-0000-0000-0000-000000000001', 'Try Ahmed, he fixed mine last month.', '10000000-0000-0000-0000-000000000001');
select pg_temp.check((select count(*) from public.answers) = 1, 'neighbor sees the answer');
select pg_temp.expect_error($$update public.questions set title = 'Changed by someone else'$$, 'owners cannot edit questions');
select pg_temp.expect_error($$select public.set_post_status('question', '20000000-0000-0000-0000-000000000001', true)$$, 'owners cannot hide posts');
select pg_temp.act_as('00000000-0000-0000-0000-000000000003');
select pg_temp.check((select count(*) from public.questions) = 0, 'unverified owner sees no questions');
select pg_temp.expect_error($$insert into public.questions (title) values ('Can I ask before approval?')$$, 'unverified owner cannot ask');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select public.set_post_status('question', '20000000-0000-0000-0000-000000000001', true);
select pg_temp.act_as('00000000-0000-0000-0000-000000000004');
select pg_temp.check((select count(*) from public.questions) = 0, 'hidden question disappears for neighbors');
select pg_temp.check((select count(*) from public.answers) = 0, 'answers to a hidden question disappear too');
select pg_temp.expect_error($$insert into public.answers (question_id, body) values ('20000000-0000-0000-0000-000000000001', 'Still answering')$$, 'cannot answer a hidden question');
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select pg_temp.check((select count(*) from public.questions) = 1, 'author still sees their hidden question');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select pg_temp.check((select count(*) from public.audit_log where action = 'hide_post') = 1, 'hiding is logged');

-- 9. Notifications
select pg_temp.act_as('00000000-0000-0000-0000-000000000002');
insert into public.questions (id, title) values ('20000000-0000-0000-0000-000000000002', 'Best nursery near the compound?');
select pg_temp.check((select count(*) from public.notifications where question_id = '20000000-0000-0000-0000-000000000002') = 0, 'asker is not notified of their own question');
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select pg_temp.check((select count(*) from public.notifications where question_id = '20000000-0000-0000-0000-000000000002' and kind = 'new_question') = 1, 'neighbors are notified of new questions');
insert into public.answers (question_id, body) values ('20000000-0000-0000-0000-000000000002', 'Little Stars, near gate 2.');
select pg_temp.expect_error($$insert into public.notifications (user_id, kind, question_id) values (auth.uid(), 'new_answer', '20000000-0000-0000-0000-000000000002')$$, 'owners cannot create notifications');
select pg_temp.act_as('00000000-0000-0000-0000-000000000002');
select pg_temp.check((select count(*) from public.notifications where question_id = '20000000-0000-0000-0000-000000000002' and kind = 'new_answer') = 1, 'asker is notified of the answer');
select pg_temp.act_as('00000000-0000-0000-0000-000000000004');
insert into public.answers (question_id, body) values ('20000000-0000-0000-0000-000000000002', 'Also Happy Kids.');
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select pg_temp.check((select count(*) from public.notifications where question_id = '20000000-0000-0000-0000-000000000002' and kind = 'new_answer') = 1, 'earlier answerer is notified of later answers');
update public.notifications set read_at = now();
select pg_temp.check((select count(*) from public.notifications where read_at is null) = 0, 'owner can mark their notifications read');
select pg_temp.act_as('00000000-0000-0000-0000-000000000004');
select pg_temp.check((select count(*) from public.notifications where user_id <> auth.uid()) = 0, 'owners only see their own notifications');

select pg_temp.act_as('');
set role anon;
select pg_temp.expect_error($$select * from public.worker_trade_stats$$, 'anonymous visitors cannot read stats');
select pg_temp.expect_error($$select * from public.questions$$, 'anonymous visitors cannot read questions');

reset role;
\echo ALL CHECKS PASSED
