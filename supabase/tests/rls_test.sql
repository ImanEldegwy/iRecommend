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
insert into public.profiles (id, full_name, phone, building, unit_number, role, status, consented_at, consent_version)
values ('00000000-0000-0000-0000-00000000000a', 'Admin', '01000000000', 'B1', '1', 'admin', 'verified', now(), '2026-12');
-- The first community and its leader (in production, the migration moves today's data into it).
insert into public.communities (id, name, status, invite_code, created_by)
values ('c0000000-0000-0000-0000-000000000001', 'Palm Compound', 'active', 'palm123', '00000000-0000-0000-0000-00000000000a');
insert into public.memberships (community_id, user_id, role, status, building, unit_number)
values ('c0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'leader', 'verified', 'B1', '1');
update public.profiles set current_community_id = 'c0000000-0000-0000-0000-000000000001';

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

-- Invite codes are hidden from members, so tests read them with the owner's rights.
create or replace function pg_temp.code_of(cname text) returns text language sql security definer as $$
  select invite_code from public.communities where name = cname;
$$;

create or replace function pg_temp.check(cond boolean, label text) returns void language plpgsql as $$
begin
  if not cond then raise exception 'FAIL: %', label; end if;
  raise notice 'ok  %', label;
end $$;

set role authenticated;

-- 1. Owners sign up as pending
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select pg_temp.expect_error($$insert into public.profiles (id, full_name, phone) values (auth.uid(), 'Owner A', '01111111111')$$, 'signing up needs consent to the privacy policy');
insert into public.profiles (id, full_name, phone, consented_at, consent_version) values (auth.uid(), 'Owner A', '01111111111', now(), '2026-12');
select public.join_community('PALM123 ', 'B7', '12');
select pg_temp.expect_error($$select public.join_community('nope', 'B7', '12')$$, 'unknown invite code is refused');
select pg_temp.expect_error($$update public.memberships set status = 'verified' where user_id = auth.uid()$$, 'member cannot verify themselves');
select pg_temp.expect_error($$insert into public.memberships (community_id, user_id, building, unit_number, status)
  values ('c0000000-0000-0000-0000-000000000001', auth.uid(), 'B7', '12', 'verified')$$, 'member cannot add themselves as verified');
update public.profiles set current_community_id = 'c0000000-0000-0000-0000-000000000001' where id = auth.uid();
select pg_temp.expect_error($$insert into public.profiles (id, full_name, phone, building, unit_number, status)
  values ('00000000-0000-0000-0000-000000000002', 'X', '01111111111', 'B7', '12', 'verified')$$, 'cannot sign up someone else or as verified');
select pg_temp.expect_error($$update public.profiles set role = 'admin' where id = auth.uid()$$, 'owner cannot make themselves admin');
select pg_temp.check((select count(*) from public.workers) = 0, 'pending owner sees no workers');
select pg_temp.expect_error($$insert into public.workers (name, phone) values ('Ahmed', '01222222222')$$, 'pending owner cannot add a worker');
select pg_temp.expect_error($$select public.decide_owner(auth.uid(), true)$$, 'owner cannot approve themselves');

select pg_temp.act_as('00000000-0000-0000-0000-000000000002');
insert into public.profiles (id, full_name, phone, consented_at, consent_version) values (auth.uid(), 'Owner B', '01111111112', now(), '2026-12');
select public.join_community('palm123', 'B7', '12');
select pg_temp.act_as('00000000-0000-0000-0000-000000000003');
insert into public.profiles (id, full_name, phone, consented_at, consent_version) values (auth.uid(), 'Owner C', '01111111113', now(), '2026-12');
select public.join_community('palm123', 'B7', '12');
select pg_temp.act_as('00000000-0000-0000-0000-000000000004');
insert into public.profiles (id, full_name, phone, consented_at, consent_version) values (auth.uid(), 'Owner D', '01111111114', now(), '2026-12');
select public.join_community('palm123', 'B9', '3');

-- 2. One admin approval is enough; max 2 accounts per unit
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select public.decide_owner('00000000-0000-0000-0000-000000000001', true);
select public.decide_owner('00000000-0000-0000-0000-000000000002', true);
select pg_temp.expect_error($$select public.decide_owner('00000000-0000-0000-0000-000000000003', true)$$, 'third account on one unit is refused');
select public.decide_owner('00000000-0000-0000-0000-000000000004', true);
select pg_temp.check((select status from public.memberships where user_id = '00000000-0000-0000-0000-000000000001') = 'verified', 'approved owner is verified');
select pg_temp.check((select count(*) from public.audit_log) = 3, 'approvals are logged');

-- 3. Verified owners add workers and reviews
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select pg_temp.expect_error($$update public.memberships set building = 'B8' where user_id = auth.uid()$$, 'verified owner cannot move units');
select pg_temp.check((select count(*) from public.open_community()) = 1, 'approved owner has the community open');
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

-- 4a. Data consistency: duplicates, fixing a recommendation, merging, editing my place
select pg_temp.act_as('00000000-0000-0000-0000-000000000002');
select pg_temp.check((select match from public.similar_workers('AHMED  the Plumber')) = 'name', 'a similar name is found');
select pg_temp.check((select match from public.similar_workers('Someone', '01222222222')) = 'phone', 'the same phone is found');
select pg_temp.check(not exists (select 1 from public.similar_workers('Mona', '01999999999')), 'a different person is not flagged');
select pg_temp.expect_error($$select public.update_worker('10000000-0000-0000-0000-000000000001', 'Hacked', '01222222222', array[1])$$, 'only the person who added it or a leader can fix it');
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select public.update_worker('10000000-0000-0000-0000-000000000001', 'Ahmed the plumber', '01222222223', array[1, 2]);
select pg_temp.check((select phone from public.workers where id = '10000000-0000-0000-0000-000000000001') = '+201222222223', 'the person who added it fixes the phone');
select pg_temp.check((select count(*) from public.worker_trades where worker_id = '10000000-0000-0000-0000-000000000001') = 2, 'and adds a category');
select public.update_worker('10000000-0000-0000-0000-000000000001', 'Ahmed the plumber', '01222222222', array[2]);
select pg_temp.check(exists (select 1 from public.worker_trades where worker_id = '10000000-0000-0000-0000-000000000001' and trade_id = 1), 'a category with reviews is kept');
insert into public.workers (id, name, phone) values ('10000000-0000-0000-0000-0000000000d1', 'Ahmed plumber copy', '01222222299');
insert into public.worker_trades values ('10000000-0000-0000-0000-0000000000d1', 3);
select pg_temp.expect_error($$select public.update_worker('10000000-0000-0000-0000-0000000000d1', 'Copy', '01222222222', array[3])$$, 'cannot take another recommendation''s phone');
select pg_temp.expect_error($$select public.merge_workers('10000000-0000-0000-0000-0000000000d1', '10000000-0000-0000-0000-000000000001')$$, 'members cannot merge');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select public.merge_workers('10000000-0000-0000-0000-0000000000d1', '10000000-0000-0000-0000-000000000001');
select pg_temp.check((select merged_into from public.workers where id = '10000000-0000-0000-0000-0000000000d1') = '10000000-0000-0000-0000-000000000001', 'leader merges a duplicate');
select pg_temp.check(exists (select 1 from public.worker_trades where worker_id = '10000000-0000-0000-0000-000000000001' and trade_id = 3), 'the duplicate''s categories move over');
select pg_temp.check(not exists (select 1 from public.similar_workers('Ahmed plumber copy') where id = '10000000-0000-0000-0000-0000000000d1'), 'merged recommendations are not suggested');
select public.update_worker('10000000-0000-0000-0000-000000000001', 'Ahmed the plumber', '01222222222', array[1]);
-- 4a-ii. Grades and school systems on a teacher
select pg_temp.check((select count(*) from public.trades where category = 'teachers') = 14, 'subject teacher categories exist');
select public.set_worker_levels('10000000-0000-0000-0000-000000000001', array['primary', 'ks3', 'primary'], array['british']);
select pg_temp.check((select grade_levels from public.workers where id = '10000000-0000-0000-0000-000000000001') = array['ks3', 'primary'], 'leader sets grades, without repeats');
select pg_temp.expect_error($$select public.set_worker_levels('10000000-0000-0000-0000-000000000001', array['grade99'], '{}')$$, 'unknown grades are refused');
select pg_temp.expect_error($$select public.set_worker_levels('10000000-0000-0000-0000-0000000000d1', array['kg'], '{}')$$, 'merged recommendations cannot be changed');
select pg_temp.act_as('00000000-0000-0000-0000-000000000002');
select public.set_worker_levels('10000000-0000-0000-0000-000000000001', array['igcse'], array['national', 'american']);
select pg_temp.check((select curricula from public.workers where id = '10000000-0000-0000-0000-000000000001') = array['american', 'national'], 'a reviewer sets school systems');
select pg_temp.act_as('00000000-0000-0000-0000-000000000003');
select pg_temp.expect_error($$select public.set_worker_levels('10000000-0000-0000-0000-000000000001', '{}', '{}')$$, 'people waiting to join cannot change it');
reset role;
select pg_temp.check(exists (select 1 from public.audit_log where action = 'set_worker_levels'), 'grade changes are logged');
set role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select public.update_my_membership('B1', '7', 'owner');
reset role;
select pg_temp.check((select unit_number from public.memberships where user_id = '00000000-0000-0000-0000-000000000001' and community_id = 'c0000000-0000-0000-0000-000000000001') = '7', 'members update their place');
select pg_temp.check(exists (select 1 from public.audit_log where action = 'update_place'), 'a change of place is logged');
set role authenticated;
select pg_temp.expect_error($$select public.update_my_membership('B1', '', 'owner')$$, 'a compound unit is required');
select pg_temp.expect_error($$select public.update_my_membership('B1', '7', 'parent')$$, 'member type must fit the community');
reset role;
delete from public.workers where id = '10000000-0000-0000-0000-0000000000d1';
delete from public.worker_trades where worker_id = '10000000-0000-0000-0000-000000000001' and trade_id = 3;
set role authenticated;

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
select pg_temp.check((select count(*) from public.profiles) = 4, 'verified owner sees verified neighbors (admin, A, B, D)');
select pg_temp.expect_error($$select unit_number from public.memberships$$, 'owners cannot read neighbors'' unit numbers');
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
insert into public.questions (id, topic_id, title) values
  ('20000000-0000-0000-0000-000000000002', (select id from public.topics where slug = 'health'), 'Good pediatrician near the compound?');
select pg_temp.check((select count(*) from public.topics where 'compound' = any (kinds)) = 11, 'members read the list of topics');
select pg_temp.expect_error($$insert into public.questions (topic_id, title) values ((select id from public.topics where slug = 'school_exams'), 'Exam dates?')$$, 'a compound cannot use a school topic');
select pg_temp.check((select t.slug from public.questions q join public.topics t on t.id = q.topic_id
                      where q.id = '20000000-0000-0000-0000-000000000002') = 'health', 'a question can have a topic');
select pg_temp.expect_error($$insert into public.topics (slug, name_ar, name_en, icon) values ('x', 'x', 'x', 'x')$$, 'members cannot add topics');
delete from public.questions where id = '20000000-0000-0000-0000-000000000002';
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

-- 9b. Marketplace
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
insert into public.listings (id, title, price_egp, condition, contact_phone, photo_paths) values
  ('30000000-0000-0000-0000-000000000001', 'Baby stroller', 1500, 'like_new', '01001234567',
   array['00000000-0000-0000-0000-000000000001/a.jpg']);
select pg_temp.expect_error($$insert into public.listings (title, contact_phone, seller_id) values ('Not mine', '01001234567', '00000000-0000-0000-0000-000000000004')$$, 'cannot list as someone else');
select pg_temp.expect_error($$insert into public.listings (title, contact_phone, photo_paths) values ('Stolen photo', '01001234567', array['00000000-0000-0000-0000-000000000004/b.jpg'])$$, 'cannot use another person''s photos');
select pg_temp.expect_error($$insert into public.listings (title, contact_phone, status) values ('Pre-hidden', '01001234567', 'hidden')$$, 'new listings start available');
update public.listings set status = 'reserved', price_egp = 1200 where id = '30000000-0000-0000-0000-000000000001';
select pg_temp.check((select status from public.listings where id = '30000000-0000-0000-0000-000000000001') = 'reserved', 'seller marks their listing reserved');
select pg_temp.act_as('00000000-0000-0000-0000-000000000004');
select pg_temp.check((select count(*) from public.listings) = 1, 'neighbor sees the listing');
update public.listings set price_egp = 1 where id = '30000000-0000-0000-0000-000000000001';
select pg_temp.check((select price_egp from public.listings where id = '30000000-0000-0000-0000-000000000001') = 1200, 'neighbor cannot change someone else''s listing');
delete from public.listings where id = '30000000-0000-0000-0000-000000000001';
select pg_temp.check((select count(*) from public.listings) = 1, 'neighbor cannot delete someone else''s listing');
select pg_temp.act_as('00000000-0000-0000-0000-000000000003');
select pg_temp.check((select count(*) from public.listings) = 0, 'unverified owner sees no listings');
select pg_temp.expect_error($$insert into public.listings (title, contact_phone) values ('Before approval', '01001234567')$$, 'unverified owner cannot sell');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
update public.listings set status = 'hidden' where id = '30000000-0000-0000-0000-000000000001';
select pg_temp.act_as('00000000-0000-0000-0000-000000000004');
select pg_temp.check((select count(*) from public.listings) = 0, 'hidden listing disappears for neighbors');
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select pg_temp.check((select count(*) from public.listings) = 0, 'hidden listing is not shown to its seller either');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
update public.listings set status = 'available' where id = '30000000-0000-0000-0000-000000000001';
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select pg_temp.expect_error($$update public.listings set status = 'hidden' where id = '30000000-0000-0000-0000-000000000001'$$, 'sellers cannot hide listings themselves');
select pg_temp.expect_error($$update public.listings set seller_id = '00000000-0000-0000-0000-000000000004' where id = '30000000-0000-0000-0000-000000000001'$$, 'seller cannot be changed');

-- 9c. Events and campaigns
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
insert into public.events (id, kind, title, location, starts_at, photo_path) values
  ('40000000-0000-0000-0000-000000000001', 'event', 'Winter bazaar', 'Club house', now() + interval '3 days',
   '00000000-0000-0000-0000-000000000001/e.jpg');
insert into public.events (id, kind, title, how_to_help) values
  ('40000000-0000-0000-0000-000000000002', 'campaign', 'Blankets for winter', 'Drop blankets at gate 2');
select pg_temp.expect_error($$insert into public.events (kind, title) values ('event', 'No date')$$, 'an event needs a date');
select pg_temp.expect_error($$insert into public.events (kind, title, starts_at, author_id) values ('event', 'Not mine', now(), '00000000-0000-0000-0000-000000000004')$$, 'cannot post as someone else');
select pg_temp.expect_error($$insert into public.events (kind, title, link_url) values ('campaign', 'Bad link', 'javascript:alert(1)')$$, 'links must be https');
select pg_temp.expect_error($$insert into public.events (kind, title, photo_path) values ('campaign', 'Stolen photo', '00000000-0000-0000-0000-000000000004/x.jpg')$$, 'cannot use another person''s photo');
-- Approval: a member's post waits for a leader.
select pg_temp.check((select count(*) from public.events where status = 'pending') = 2, 'members'' new posts wait for approval');
select pg_temp.expect_error($$update public.events set status = 'visible' where id = '40000000-0000-0000-0000-000000000001'$$, 'authors cannot approve their own post');
select pg_temp.expect_error($$select public.decide_event('40000000-0000-0000-0000-000000000001', true)$$, 'members cannot approve events');
select pg_temp.act_as('00000000-0000-0000-0000-000000000004');
select pg_temp.check((select count(*) from public.events) = 0, 'neighbors do not see posts waiting for approval');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select pg_temp.check((select count(*) from public.events where status = 'pending') = 2, 'leaders see posts waiting for approval');
select public.decide_event('40000000-0000-0000-0000-000000000001', true);
select public.decide_event('40000000-0000-0000-0000-000000000002', true, 'Thanks!');
select pg_temp.expect_error($$select public.decide_event('40000000-0000-0000-0000-000000000002', false)$$, 'a post is decided once');
select pg_temp.check((select status from public.events where id = '40000000-0000-0000-0000-000000000002') = 'visible', 'approved post is live');
insert into public.events (id, kind, title) values ('40000000-0000-0000-0000-0000000000a1', 'campaign', 'Leader drive');
select pg_temp.check((select status from public.events where id = '40000000-0000-0000-0000-0000000000a1') = 'visible', 'leaders'' posts go live at once');
delete from public.events where id = '40000000-0000-0000-0000-0000000000a1';
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
insert into public.events (id, kind, title) values ('40000000-0000-0000-0000-0000000000b1', 'campaign', 'Will be rejected');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select public.decide_event('40000000-0000-0000-0000-0000000000b1', false, 'Not for this community');
select pg_temp.act_as('00000000-0000-0000-0000-000000000004');
select pg_temp.check(not exists (select 1 from public.events where id = '40000000-0000-0000-0000-0000000000b1'), 'neighbors do not see rejected posts');
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select pg_temp.check((select decision_note from public.events where id = '40000000-0000-0000-0000-0000000000b1') = 'Not for this community', 'author sees why it was rejected');
select pg_temp.expect_error($$update public.events set status = 'visible' where id = '40000000-0000-0000-0000-0000000000b1'$$, 'authors cannot undo a rejection');
select pg_temp.expect_error($$update public.events set decision_note = 'ok' where id = '40000000-0000-0000-0000-0000000000b1'$$, 'authors cannot edit the leader''s note');
delete from public.events where id = '40000000-0000-0000-0000-0000000000b1';
update public.events set status = 'cancelled' where id = '40000000-0000-0000-0000-000000000001';
select pg_temp.check((select status from public.events where id = '40000000-0000-0000-0000-000000000001') = 'cancelled', 'author cancels their event');
select pg_temp.expect_error($$update public.events set status = 'hidden' where id = '40000000-0000-0000-0000-000000000002'$$, 'authors cannot hide posts');
select pg_temp.act_as('00000000-0000-0000-0000-000000000004');
select pg_temp.check((select count(*) from public.events) = 2, 'neighbor sees events and campaigns');
update public.events set title = 'Changed' where id = '40000000-0000-0000-0000-000000000002';
select pg_temp.check((select title from public.events where id = '40000000-0000-0000-0000-000000000002') = 'Blankets for winter', 'neighbor cannot edit someone else''s post');
select pg_temp.act_as('00000000-0000-0000-0000-000000000003');
select pg_temp.check((select count(*) from public.events) = 0, 'unverified owner sees no events');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
update public.events set status = 'hidden' where id = '40000000-0000-0000-0000-000000000002';
select pg_temp.act_as('00000000-0000-0000-0000-000000000004');
select pg_temp.check((select count(*) from public.events) = 1, 'hidden campaign disappears for neighbors');

-- 9d. Going or not, and tickets
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
insert into public.events (id, kind, title, starts_at, children_allowed, requires_ticket, ticket_price_egp, capacity) values
  ('40000000-0000-0000-0000-000000000003', 'event', 'Jazz night', now() + interval '5 days', false, true, 200, 3);
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select public.decide_event('40000000-0000-0000-0000-000000000003', true);
select pg_temp.act_as('00000000-0000-0000-0000-000000000004');
select pg_temp.expect_error($$select public.rsvp_event('40000000-0000-0000-0000-000000000003', 'going', 1, 1)$$, 'children cannot come to an adults-only event');
select pg_temp.check(length(public.rsvp_event('40000000-0000-0000-0000-000000000003', 'going', 2, 0)) = 6, 'booking tickets gives a 6-letter code');
select pg_temp.check((select people from public.event_counts(array['40000000-0000-0000-0000-000000000003'::uuid])) = 2, 'two people are going');
select pg_temp.expect_error($$select public.event_guests('40000000-0000-0000-0000-000000000003')$$, 'guests cannot read the guest list');
select pg_temp.expect_error($$insert into public.event_rsvps (event_id, user_id, community_id, status) values ('40000000-0000-0000-0000-000000000003', auth.uid(), public.current_community(), 'going')$$, 'answers only go through rsvp_event');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select pg_temp.expect_error($$select public.rsvp_event('40000000-0000-0000-0000-000000000003', 'going', 2, 0)$$, 'cannot book more places than are left');
select public.rsvp_event('40000000-0000-0000-0000-000000000003', 'going', 1, 0);
select pg_temp.check((select count(*) from public.event_rsvps) = 1, 'each person sees only their own answer');
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select pg_temp.check((select count(*) from public.event_guests('40000000-0000-0000-0000-000000000003')) = 2, 'the organizer sees the guest list');
select public.set_ticket_paid('40000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000004', true);
select pg_temp.check((select paid from public.event_guests('40000000-0000-0000-0000-000000000003') where user_id = '00000000-0000-0000-0000-000000000004'), 'the organizer marks a booking paid');
-- 9e. Organizer team: helpers see ticket codes, mark paid and check people in
select pg_temp.check((select count(*) from public.event_team_candidates('40000000-0000-0000-0000-000000000003', 'owner d')) = 1, 'the organizer finds neighbors by name');
select pg_temp.expect_error($$select public.event_team_add('40000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000003')$$, 'only verified members can join the team');
select public.event_team_add('40000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000004');
select pg_temp.check((select count(*) from public.event_team_list('40000000-0000-0000-0000-000000000003')) = 2, 'the team lists the organizer and the helper');
select pg_temp.act_as('00000000-0000-0000-0000-000000000004');
select pg_temp.check(public.is_event_staff('40000000-0000-0000-0000-000000000003'), 'the helper is on the team');
select pg_temp.check((select count(*) from public.event_team) = 1, 'the helper sees their own team row');
select pg_temp.check((select count(*) from public.event_guests('40000000-0000-0000-0000-000000000003') where ticket_code is not null) = 2, 'the helper sees the ticket codes');
select public.set_ticket_checked_in('40000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-00000000000a', true);
select pg_temp.check((select checked_in_at is not null from public.event_guests('40000000-0000-0000-0000-000000000003') where user_id = '00000000-0000-0000-0000-00000000000a'), 'the helper checks a guest in');
select public.set_ticket_paid('40000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-00000000000a', true);
select pg_temp.expect_error($$select public.event_team_add('40000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-00000000000a')$$, 'helpers cannot add others');
select pg_temp.expect_error($$select * from public.event_team_candidates('40000000-0000-0000-0000-000000000003', 'admin')$$, 'helpers cannot search for helpers');
select pg_temp.expect_error($$insert into public.event_team (event_id, user_id) values ('40000000-0000-0000-0000-000000000003', auth.uid())$$, 'the team only changes through the functions');
update public.events set title = 'Taken over' where id = '40000000-0000-0000-0000-000000000003';
select pg_temp.check((select title from public.events where id = '40000000-0000-0000-0000-000000000003') = 'Jazz night', 'helpers cannot edit the event');
select public.event_team_remove('40000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000004');
select pg_temp.expect_error($$select public.event_guests('40000000-0000-0000-0000-000000000003')$$, 'after leaving the team the guest list is closed');
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select public.event_team_add('40000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000004');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select public.event_team_remove('40000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000004');
select pg_temp.check((select count(*) from public.event_team_list('40000000-0000-0000-0000-000000000003')) = 1, 'a leader removes a helper');
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
-- 9f. "I'll help" on campaigns
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
insert into public.events (id, kind, title) values ('40000000-0000-0000-0000-000000000004', 'campaign', 'Trees for villas');
select pg_temp.act_as('00000000-0000-0000-0000-000000000004');
select public.help_campaign('40000000-0000-0000-0000-000000000004', true, 'Two trees', true);
select pg_temp.check((select people from public.event_counts(array['40000000-0000-0000-0000-000000000004'::uuid])) = 1, 'a neighbor says they will help');
select pg_temp.expect_error($$select public.help_campaign('40000000-0000-0000-0000-000000000004', true, repeat('x', 201))$$, 'help notes are short');
select pg_temp.expect_error($$select public.rsvp_event('40000000-0000-0000-0000-000000000004', 'going', 1, 0)$$, 'campaigns are not booked like events');
select pg_temp.expect_error($$select public.help_campaign('40000000-0000-0000-0000-000000000003', true)$$, 'events are not helped like campaigns');
select pg_temp.expect_error($$select public.event_guests('40000000-0000-0000-0000-000000000004')$$, 'helpers cannot read the helper list');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select pg_temp.check((select note from public.event_guests('40000000-0000-0000-0000-000000000004')) = 'Two trees', 'the organizer sees the note');
select pg_temp.check((select phone from public.event_guests('40000000-0000-0000-0000-000000000004')) is not null, 'the organizer sees a shared phone');
select pg_temp.act_as('00000000-0000-0000-0000-000000000004');
select public.help_campaign('40000000-0000-0000-0000-000000000004', false);
select pg_temp.check((select count(*) from public.event_counts(array['40000000-0000-0000-0000-000000000004'::uuid])) = 0, 'taking help back removes it');
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
-- 9g. Inviting neighbors to a post
select pg_temp.expect_error($$select public.invite_to_event('40000000-0000-0000-0000-000000000004', array['00000000-0000-0000-0000-000000000004'::uuid])$$, 'only the organizer team invites');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select pg_temp.check((select count(*) from public.invite_candidates('40000000-0000-0000-0000-000000000004', 'owner d')) = 1, 'the organizer finds neighbors to invite');
select pg_temp.check(public.invite_to_event('40000000-0000-0000-0000-000000000004', array['00000000-0000-0000-0000-000000000004'::uuid, '00000000-0000-0000-0000-000000000003'::uuid]) = 1, 'only verified neighbors are invited');
select pg_temp.check(public.invite_to_event('40000000-0000-0000-0000-000000000004', array['00000000-0000-0000-0000-000000000004'::uuid]) = 0, 'nobody is invited twice');
select pg_temp.check((select count(*) from public.invite_candidates('40000000-0000-0000-0000-000000000004', 'owner d')) = 0, 'invited people are not suggested again');
select pg_temp.check((select answer from public.event_invites_list('40000000-0000-0000-0000-000000000004')) = 'none', 'the organizer sees who has not answered');
select pg_temp.act_as('00000000-0000-0000-0000-000000000004');
select pg_temp.check((select count(*) from public.notifications where kind = 'event_invite' and event_id = '40000000-0000-0000-0000-000000000004') = 1, 'the neighbor gets a notification');
select pg_temp.check((select count(*) from public.event_invites) = 1, 'the neighbor sees their invitation');
select pg_temp.expect_error($$select public.invite_to_event('40000000-0000-0000-0000-000000000004', array['00000000-0000-0000-0000-000000000001'::uuid])$$, 'guests cannot invite others');
select pg_temp.expect_error($$insert into public.event_invites (event_id, user_id) values ('40000000-0000-0000-0000-000000000004', auth.uid())$$, 'invitations only go through the function');
select public.help_campaign('40000000-0000-0000-0000-000000000004', true);
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select pg_temp.check((select answer from public.event_invites_list('40000000-0000-0000-0000-000000000004')) = 'going', 'the organizer sees the answer');
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select pg_temp.act_as('00000000-0000-0000-0000-000000000004');
select public.rsvp_event('40000000-0000-0000-0000-000000000003', 'not_going');
select pg_temp.check((select people from public.event_counts(array['40000000-0000-0000-0000-000000000003'::uuid])) = 1, 'changing to not going frees the places');
select pg_temp.expect_error($$select public.rsvp_event('40000000-0000-0000-0000-000000000001', 'going', 1, 0)$$, 'cannot answer a cancelled event');
select pg_temp.act_as('00000000-0000-0000-0000-000000000003');
select pg_temp.expect_error($$select public.rsvp_event('40000000-0000-0000-0000-000000000003', 'going', 1, 0)$$, 'unverified people cannot answer');

-- 10. Communities are separate tenants
select pg_temp.act_as('00000000-0000-0000-0000-000000000004');
select pg_temp.expect_error($$select * from public.list_pending_communities()$$, 'members cannot list communities waiting for approval');
select public.create_community('Nile Towers', 'Cairo', 'Our towers', 'T1', '501');
select pg_temp.check((select community_status from public.my_communities() where name = 'Nile Towers') = 'pending', 'new community waits for approval');
select pg_temp.expect_error($$select public.decide_community((select id from public.communities where name = 'Nile Towers'), true)$$, 'requester cannot approve their own community');
select pg_temp.check((select count(*) from public.community_by_invite(pg_temp.code_of('Nile Towers'))) = 0, 'pending community cannot be joined');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select pg_temp.check((select count(*) from public.list_pending_communities()) = 1, 'platform admin lists the waiting community');
select public.decide_community(id, true) from public.list_pending_communities();
select pg_temp.act_as('00000000-0000-0000-0000-000000000004');
update public.profiles set current_community_id = (select id from public.communities where name = 'Nile Towers') where id = auth.uid();
select pg_temp.check((select name from public.open_community()) = 'Nile Towers', 'leader opens the new community');
select pg_temp.check(public.is_admin(), 'requester leads the new community');
select pg_temp.check((select count(*) from public.workers) = 0, 'new community sees none of the first community''s workers');
select pg_temp.check((select count(*) from public.questions) = 0, 'new community sees none of the first community''s questions');
select pg_temp.check((select count(*) from public.worker_trade_stats) = 0, 'new community sees none of the first community''s stats');
select pg_temp.check((select count(*) from public.notifications) = 0, 'notifications from the other community are not shown');
insert into public.workers (id, name, phone) values ('10000000-0000-0000-0000-000000000002', 'Ahmed again', '01222222222');
select pg_temp.check((select count(*) from public.workers) = 1, 'same phone can be listed in another community');
insert into public.questions (id, title) values ('20000000-0000-0000-0000-000000000003', 'Good pediatrician nearby?');
select pg_temp.expect_error($$insert into public.questions (title, community_id) values ('Posting into the other compound', 'c0000000-0000-0000-0000-000000000001')$$, 'cannot post into a community you do not have open');
select pg_temp.expect_error($$select public.set_post_status('question', '20000000-0000-0000-0000-000000000001', false)$$, 'leader cannot moderate another community');
select set_config('test.nile_code', public.my_invite_code(), false);

select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select pg_temp.check((select count(*) from public.workers) = 1, 'first community still sees only its own worker');
select pg_temp.check((select count(*) from public.questions where id = '20000000-0000-0000-0000-000000000003') = 0, 'first community cannot see the other community''s question');
select pg_temp.check((select count(*) from public.notifications where question_id = '20000000-0000-0000-0000-000000000003') = 0, 'members of other communities are not notified');
select public.join_community(current_setting('test.nile_code'), 'T2', '7');
update public.profiles set current_community_id = (select id from public.communities where name = 'Nile Towers') where id = auth.uid();
select pg_temp.check(not public.is_verified(), 'a pending member of the second community sees nothing there');
select pg_temp.check((select count(*) from public.questions) = 0, 'pending member sees no questions');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select pg_temp.check((select count(*) from public.list_pending_owners() where full_name = 'Owner A') = 0, 'first leader does not see the other community''s join requests');
select pg_temp.expect_error($$select public.decide_owner('00000000-0000-0000-0000-000000000001', true)$$, 'first leader cannot approve members of another community');
select pg_temp.act_as('00000000-0000-0000-0000-000000000004');
select pg_temp.check((select count(*) from public.list_pending_owners()) = 1, 'second leader sees the join request');
select pg_temp.check(public.my_invite_code() = current_setting('test.nile_code'), 'leader reads the invite code');
select public.decide_owner('00000000-0000-0000-0000-000000000001', true);
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select pg_temp.check((select count(*) from public.questions) = 1, 'approved member sees the second community''s question');
select pg_temp.check((select count(*) from public.listings) = 0, 'the first community''s listings stay in the first community');
select pg_temp.check((select count(*) from public.events) = 0, 'the first community''s events stay in the first community');
select pg_temp.check((select count(*) from public.my_communities()) = 2, 'member belongs to two communities');
select pg_temp.expect_error($$select public.my_invite_code()$$, 'members cannot read the invite code');
select pg_temp.act_as('00000000-0000-0000-0000-000000000004');
select public.set_member_role('00000000-0000-0000-0000-000000000001', true);
select pg_temp.expect_error($$select public.set_member_role('00000000-0000-0000-0000-000000000001', false); select public.set_member_role('00000000-0000-0000-0000-000000000004', false)$$, 'the last leader cannot step down');

-- 10b. Community themes
select pg_temp.check((select theme from public.open_community()) = 'classic', 'communities start with the classic theme');
update public.communities set theme = 'sage' where id = public.current_community();
select pg_temp.check((select theme from public.open_community()) = 'sage', 'leader changes the community theme');
select pg_temp.expect_error($$update public.communities set theme = 'neon' where id = public.current_community()$$, 'unknown themes are refused');
select pg_temp.act_as('00000000-0000-0000-0000-000000000002');
update public.communities set theme = 'crimson';
select pg_temp.check((select theme from public.communities where id = 'c0000000-0000-0000-0000-000000000001') = 'classic', 'members cannot change the theme');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
update public.communities set theme = 'crimson' where name = 'Nile Towers';
select pg_temp.act_as('00000000-0000-0000-0000-000000000004');
select pg_temp.check((select theme from public.open_community()) = 'sage', 'leaders cannot change another community''s theme');

-- 10c. Community types: schools ask different questions and don't use units
select pg_temp.act_as('00000000-0000-0000-0000-000000000004');
select pg_temp.expect_error($$select public.create_community('Wrong school', null, null, 'Grade 5', null, 'school', 'owner')$$, 'an owner does not fit a school');
select public.create_community('Kingdom School', 'Cairo', null, 'Administration', null, 'school', 'staff');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select pg_temp.check((select kind from public.list_pending_communities() where name = 'Kingdom School') = 'school', 'platform admin sees the kind of a requested community');
select public.decide_community(id, true) from public.list_pending_communities() where name = 'Kingdom School';
select pg_temp.act_as('00000000-0000-0000-0000-000000000004');
update public.profiles set current_community_id = (select id from public.communities where name = 'Kingdom School') where id = auth.uid();
select pg_temp.check((select kind from public.open_community()) = 'school', 'the open community reports its kind');
select pg_temp.check((select member_type from public.open_community()) = 'staff', 'the leader is staff of the school');
select set_config('test.school_code', public.my_invite_code(), false);
select pg_temp.check((select kind from public.community_by_invite(current_setting('test.school_code'))) = 'school', 'the invite shows the kind');
select pg_temp.act_as('00000000-0000-0000-0000-000000000002');
select pg_temp.expect_error($$select public.join_community(current_setting('test.school_code'), 'Grade 5', 'B', null, 'tenant')$$, 'a tenant does not fit a school');
select public.join_community(current_setting('test.school_code'), 'Grade 5', 'B', null, 'parent', 'Ali', true);
select pg_temp.act_as('00000000-0000-0000-0000-000000000003');
select public.join_community(current_setting('test.school_code'), 'Grade 5', 'B', null, 'parent', 'Laila', true);
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select public.join_community(current_setting('test.school_code'), 'Science', null, null, 'teacher');
select pg_temp.act_as('00000000-0000-0000-0000-000000000004');
select pg_temp.check((select child_name from public.list_pending_owners() where full_name = 'Owner B') = 'Ali', 'leader sees the child''s name');
select pg_temp.check(public.approve_owners(array(select id from public.list_pending_owners()) || '00000000-0000-0000-0000-0000000000ff'::uuid) = 3,
  'leader approves everyone waiting at once; an unknown person is skipped');
select pg_temp.check((select count(*) from public.memberships m join public.communities c on c.id = m.community_id
  where c.name = 'Kingdom School' and m.status = 'verified') = 4, 'many parents of one class and a teacher with no class are all approved');
select pg_temp.act_as('00000000-0000-0000-0000-000000000002');
update public.profiles set current_community_id = (select id from public.communities where name = 'Kingdom School') where id = auth.uid();
select pg_temp.check((select count(*) from public.notifications where kind = 'member_approved') = 1, 'an approved parent is told once');
select pg_temp.expect_error($$select public.approve_owners(array[auth.uid()])$$, 'a member cannot approve people');
insert into public.questions (topic_id, title) values ((select id from public.topics where slug = 'school_exams'), 'When are the mid-year exams?');
select pg_temp.check((select c.name from public.questions q join public.communities c on c.id = q.community_id
  where q.title = 'When are the mid-year exams?') = 'Kingdom School', 'a parent asks with a school topic');
insert into public.questions (topic_id, title) values ((select id from public.topics where slug = 'other'), 'Anything else works in a school');
select pg_temp.expect_error($$insert into public.questions (topic_id, title) values ((select id from public.topics where slug = 'cars'), 'Car mechanic?')$$, 'a school cannot use compound topics');
select pg_temp.expect_error($$update public.questions set topic_id = (select id from public.topics where slug = 'pets') where title = 'When are the mid-year exams?'$$, 'nor move a question to one');
select pg_temp.expect_error($$select public.join_community('palm123', 'B9', '', null, 'owner')$$, 'compounds still need a unit number');
select pg_temp.expect_error($$select public.join_community('palm123', 'B9', '1', null, 'parent')$$, 'a parent does not fit a compound');


-- Privacy and member management (security review H2, H3, H5)
reset role;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000005', 'e@example.com'),
  ('00000000-0000-0000-0000-000000000006', 'f@example.com'),
  ('00000000-0000-0000-0000-000000000007', 'g@example.com');
set role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-000000000005');
insert into public.profiles (id, full_name, phone, consented_at, consent_version) values (auth.uid(), 'Founder E', '01111111115', now(), '2026-12');
select pg_temp.expect_error($$select public.create_community('Child school', null, null, 'Grade 1', 'A', 'school', 'parent', 'Omar')$$, 'a child''s name needs guardian consent');
select public.create_community('Lotus Towers', 'Giza', null, 'L1', '1');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select public.decide_community((select id from public.communities where name = 'Lotus Towers'), true);
select set_config('test.lotus', (select id::text from public.communities where name = 'Lotus Towers'), false);
select set_config('test.lotus_code', pg_temp.code_of('Lotus Towers'), false);
select pg_temp.act_as('00000000-0000-0000-0000-000000000006');
insert into public.profiles (id, full_name, phone, consented_at, consent_version) values (auth.uid(), 'Member F', '01111111116', now(), '2026-12');
select public.join_community(current_setting('test.lotus_code'), 'L2', '5');
select pg_temp.act_as('00000000-0000-0000-0000-000000000007');
insert into public.profiles (id, full_name, phone, consented_at, consent_version) values (auth.uid(), 'Member G', '01111111117', now(), '2026-12');
select public.join_community(current_setting('test.lotus_code'), 'L3', '7');
select pg_temp.act_as('00000000-0000-0000-0000-000000000005');
update public.profiles set current_community_id = current_setting('test.lotus')::uuid where id = auth.uid();
select public.decide_owner(id, true) from public.list_pending_owners();
select pg_temp.check((select count(*) from public.list_members()) = 3, 'leader lists the members');
select pg_temp.check((select is_founder from public.list_members() where full_name = 'Founder E'), 'founder is marked');

select pg_temp.act_as('00000000-0000-0000-0000-000000000006');
update public.profiles set current_community_id = current_setting('test.lotus')::uuid where id = auth.uid();
insert into public.questions (topic_id, title) values ((select id from public.topics where slug = 'other'), 'Lotus question from F');
select pg_temp.expect_error($$select * from public.list_members()$$, 'members cannot list members');
select pg_temp.expect_error($$select public.set_member_status('00000000-0000-0000-0000-000000000007', 'suspend')$$, 'members cannot suspend others');
select pg_temp.expect_error($$update public.profiles set consented_at = null where id = auth.uid()$$, 'consent cannot be edited directly');
select public.accept_terms('2026-12');

select pg_temp.act_as('00000000-0000-0000-0000-000000000005');
select pg_temp.expect_error($$select public.set_member_status(auth.uid(), 'suspend')$$, 'a leader cannot suspend themselves');
select public.set_member_status('00000000-0000-0000-0000-000000000006', 'suspend', 'Spam');
select pg_temp.check((select status from public.list_members() where full_name = 'Member F') = 'suspended', 'member is suspended');
select pg_temp.check((select count(*) from public.audit_log where action = 'suspend_member') = 1, 'suspension is logged');
select pg_temp.act_as('00000000-0000-0000-0000-000000000006');
select pg_temp.check(public.current_community() is null, 'a suspended member has no open community');
select pg_temp.check((select count(*) from public.questions) = 0, 'a suspended member sees no posts');
select pg_temp.expect_error($$select public.join_community(current_setting('test.lotus_code'), 'L2', '5')$$, 'a suspended member cannot ask to rejoin');
select pg_temp.act_as('00000000-0000-0000-0000-000000000005');
select public.set_member_status('00000000-0000-0000-0000-000000000006', 'reinstate');
select pg_temp.act_as('00000000-0000-0000-0000-000000000006');
update public.profiles set current_community_id = current_setting('test.lotus')::uuid where id = auth.uid();
select pg_temp.check(public.current_community() = current_setting('test.lotus')::uuid, 'a reinstated member is back in');

select pg_temp.act_as('00000000-0000-0000-0000-000000000005');
select public.set_member_role('00000000-0000-0000-0000-000000000007', true);
select pg_temp.act_as('00000000-0000-0000-0000-000000000007');
update public.profiles set current_community_id = current_setting('test.lotus')::uuid where id = auth.uid();
select pg_temp.expect_error($$select public.set_member_status('00000000-0000-0000-0000-000000000005', 'remove')$$, 'the founder cannot be removed');
select pg_temp.expect_error($$select public.set_member_role('00000000-0000-0000-0000-000000000005', false)$$, 'the founder cannot be stepped down');
select public.set_member_status('00000000-0000-0000-0000-000000000006', 'remove');
select pg_temp.act_as('00000000-0000-0000-0000-000000000006');
select pg_temp.check(public.current_community() is null, 'a removed member loses access');
select public.join_community(current_setting('test.lotus_code'), 'L2', '5');
select pg_temp.check((select status from public.memberships where user_id = auth.uid() and community_id = current_setting('test.lotus')::uuid) = 'pending',
  'a removed member can ask to join again');

select pg_temp.act_as('00000000-0000-0000-0000-000000000005');
select pg_temp.check((select count(*) from public.communities_needing_leader()) = 0, 'founder can go: another leader remains');
select pg_temp.act_as('00000000-0000-0000-0000-000000000007');
select public.leave_community(current_setting('test.lotus')::uuid);
select pg_temp.check(public.current_community() is null, 'leaving closes the community');
select pg_temp.act_as('00000000-0000-0000-0000-000000000005');
select pg_temp.check((select count(*) from public.list_members()) = 1, 'a member who left is off the list');
select pg_temp.act_as('00000000-0000-0000-0000-000000000006');
select public.leave_community(current_setting('test.lotus')::uuid);
select pg_temp.check((select status from public.memberships where user_id = auth.uid() and community_id = current_setting('test.lotus')::uuid) = 'former',
  'withdrawing a request after rejoining keeps the old posts as a former member');

-- Delete account: F (one question, no leadership) can go; it all disappears.
select public.delete_my_account();
reset role;
select pg_temp.check(not exists (select 1 from auth.users where id = '00000000-0000-0000-0000-000000000006'), 'account is deleted');
select pg_temp.check(not exists (select 1 from public.profiles where id = '00000000-0000-0000-0000-000000000006'), 'profile is deleted');
select pg_temp.check(not exists (select 1 from public.questions where title = 'Lotus question from F'), 'their posts are deleted');
select pg_temp.check(not exists (select 1 from public.memberships where user_id = '00000000-0000-0000-0000-000000000006'), 'their memberships are deleted');
set role authenticated;
-- G rejoins and is approved, so E is the only leader with a member left: E must hand over first.
select pg_temp.act_as('00000000-0000-0000-0000-000000000007');
select public.join_community(current_setting('test.lotus_code'), 'L3', '7');
select pg_temp.act_as('00000000-0000-0000-0000-000000000005');
select public.decide_owner(id, true) from public.list_pending_owners();
select pg_temp.expect_error($$select public.leave_community(current_setting('test.lotus')::uuid)$$, 'the last leader cannot leave members behind');
select pg_temp.expect_error($$select public.delete_my_account()$$, 'the last leader cannot delete their account before handing over');


-- Limits, reports, guest phones and proof retention (security review M1, M2, M5, M6, L6, L7)
reset role;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000008', 'h@example.com'),
  ('00000000-0000-0000-0000-000000000009', 'i@example.com');
set role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-000000000008');
insert into public.profiles (id, full_name, phone, consented_at, consent_version) values (auth.uid(), 'Member H', '01111111118', now(), '2026-12');
select public.join_community(current_setting('test.lotus_code'), 'L8', '8', '00000000-0000-0000-0000-000000000008/proof.pdf');
select pg_temp.act_as('00000000-0000-0000-0000-000000000009');
insert into public.profiles (id, full_name, phone, consented_at, consent_version) values (auth.uid(), 'Member I', '01111111119', now(), '2026-12');
select public.join_community(current_setting('test.lotus_code'), 'L9', '9');
select pg_temp.act_as('00000000-0000-0000-0000-000000000005');
select public.decide_owner(id, true) from public.list_pending_owners();
reset role;
update public.profiles set current_community_id = current_setting('test.lotus')::uuid
  where id in ('00000000-0000-0000-0000-000000000007', '00000000-0000-0000-0000-000000000008', '00000000-0000-0000-0000-000000000009');
set role authenticated;

-- Daily limits
select pg_temp.act_as('00000000-0000-0000-0000-000000000007');
insert into public.questions (topic_id, title) select (select id from public.topics where slug = 'other'), 'Limit question ' || g from generate_series(1, 10) g;
select pg_temp.expect_error($$insert into public.questions (topic_id, title) values ((select id from public.topics where slug = 'other'), 'Question eleven')$$, 'an 11th question in a day is refused');
select pg_temp.act_as('00000000-0000-0000-0000-000000000005');
insert into public.questions (topic_id, title) select (select id from public.topics where slug = 'other'), 'Leader question ' || g from generate_series(1, 11) g;
select pg_temp.check((select count(*) from public.questions where title like 'Leader question %') = 11, 'leaders are not limited');
select pg_temp.act_as('00000000-0000-0000-0000-000000000007');
insert into storage.objects (bucket_id, name) select 'listing-photos', '00000000-0000-0000-0000-000000000007/' || g || '.jpg' from generate_series(1, 60) g;
select pg_temp.expect_error($$insert into storage.objects (bucket_id, name) values ('listing-photos', '00000000-0000-0000-0000-000000000007/61.jpg')$$, 'a 61st upload in a day is refused');

-- Reports and automatic hiding
insert into public.listings (id, title, contact_phone) values ('a0000000-0000-0000-0000-0000000000aa', 'Suspicious sofa', '01001234567');
select pg_temp.expect_error($$select public.report_post('listing', 'a0000000-0000-0000-0000-0000000000aa', 'mine')$$, 'cannot report your own post');
select pg_temp.expect_error($$insert into public.reports (community_id, kind, target_id, reporter_id) values (current_setting('test.lotus')::uuid, 'listing', 'a0000000-0000-0000-0000-0000000000aa', auth.uid())$$, 'reports are written only through report_post');
select pg_temp.act_as('00000000-0000-0000-0000-000000000008');
select public.report_post('listing', 'a0000000-0000-0000-0000-0000000000aa', 'Scam');
select public.report_post('listing', 'a0000000-0000-0000-0000-0000000000aa', 'Scam again');
select pg_temp.expect_error($$select * from public.list_reports()$$, 'members cannot list reports');
select pg_temp.act_as('00000000-0000-0000-0000-000000000009');
select public.report_post('listing', 'a0000000-0000-0000-0000-0000000000aa', null);
select pg_temp.check((select count(*) from public.listings where id = 'a0000000-0000-0000-0000-0000000000aa') = 1, 'two reports do not hide a post');
select pg_temp.act_as('00000000-0000-0000-0000-000000000005');
select public.report_post('listing', 'a0000000-0000-0000-0000-0000000000aa', 'Leader agrees');
select pg_temp.act_as('00000000-0000-0000-0000-000000000009');
select pg_temp.check((select count(*) from public.listings where id = 'a0000000-0000-0000-0000-0000000000aa') = 0, 'three reporters hide the post from members');
select pg_temp.act_as('00000000-0000-0000-0000-000000000005');
select pg_temp.check((select reports from public.list_reports() where target_id = 'a0000000-0000-0000-0000-0000000000aa') = 3, 'leaders see the report count');
select pg_temp.check((select hidden from public.list_reports() where target_id = 'a0000000-0000-0000-0000-0000000000aa'), 'leaders see it was hidden');
select public.resolve_reports('listing', 'a0000000-0000-0000-0000-0000000000aa', false);
select pg_temp.check((select status from public.listings where id = 'a0000000-0000-0000-0000-0000000000aa') = 'available', 'a leader can keep a reported post');
select pg_temp.check((select count(*) from public.list_reports()) = 0, 'keeping it clears its reports');
select pg_temp.check((select count(*) from public.audit_log where action = 'show_post' and target_table = 'listing') = 1, 'showing a post is logged');
select public.set_post_status('listing', 'a0000000-0000-0000-0000-0000000000aa', true);
select pg_temp.check((select count(*) from public.audit_log where action = 'hide_post' and target_table = 'listing') = 1, 'hiding a listing is logged');
select pg_temp.act_as('00000000-0000-0000-0000-000000000007');
update public.listings set status = 'available' where id = 'a0000000-0000-0000-0000-0000000000aa';
reset role;
select pg_temp.check((select status from public.listings where id = 'a0000000-0000-0000-0000-0000000000aa') = 'hidden', 'the seller cannot undo a hide');
set role authenticated;
insert into public.listings (title, contact_phone) values ('Own photo check', '01001234567');
select pg_temp.act_as('00000000-0000-0000-0000-000000000005');
select pg_temp.expect_error($$update public.listings set photo_paths = array['00000000-0000-0000-0000-000000000005/x.jpg'] where title = 'Own photo check'$$, 'a leader cannot put their photo on someone''s listing');

-- Event guests: phone numbers only if the guest shares them
select pg_temp.act_as('00000000-0000-0000-0000-000000000007');
insert into public.events (id, kind, title, starts_at) values ('e0000000-0000-0000-0000-0000000000ee', 'event', 'Lotus bazaar', now() + interval '7 days');
select pg_temp.act_as('00000000-0000-0000-0000-000000000005');
select public.decide_event('e0000000-0000-0000-0000-0000000000ee', true);
select pg_temp.act_as('00000000-0000-0000-0000-000000000008');
select public.rsvp_event('e0000000-0000-0000-0000-0000000000ee', 'going');
select pg_temp.act_as('00000000-0000-0000-0000-000000000007');
select pg_temp.check((select phone from public.event_guests('e0000000-0000-0000-0000-0000000000ee') where full_name = 'Member H') is null, 'organizer does not see an unshared number');
select pg_temp.act_as('00000000-0000-0000-0000-000000000005');
select pg_temp.check((select phone from public.event_guests('e0000000-0000-0000-0000-0000000000ee') where full_name = 'Member H') is not null, 'leaders still see it');
select pg_temp.act_as('00000000-0000-0000-0000-000000000008');
select public.set_rsvp_share_phone('e0000000-0000-0000-0000-0000000000ee', true);
select pg_temp.act_as('00000000-0000-0000-0000-000000000007');
select pg_temp.check((select phone from public.event_guests('e0000000-0000-0000-0000-0000000000ee') where full_name = 'Member H') = '01111111118', 'organizer sees a shared number');

-- Proofs are cleared 30 days after the decision
select pg_temp.act_as('00000000-0000-0000-0000-000000000005');
select pg_temp.check((select count(*) from public.expired_proofs()) = 0, 'a fresh proof is kept');
reset role;
update public.memberships set decided_at = now() - interval '31 days' where user_id = '00000000-0000-0000-0000-000000000008';
set role authenticated;
select pg_temp.check((select proof_path from public.expired_proofs()) = '00000000-0000-0000-0000-000000000008/proof.pdf', 'leaders find proofs older than 30 days');
select pg_temp.act_as('00000000-0000-0000-0000-000000000007');
select pg_temp.check((select count(*) from public.expired_proofs()) = 0, 'members do not');
select pg_temp.act_as('00000000-0000-0000-0000-000000000005');
select public.forget_proofs(array['00000000-0000-0000-0000-000000000008/proof.pdf']);
reset role;
select pg_temp.check((select proof_path from public.memberships where user_id = '00000000-0000-0000-0000-000000000008') is null, 'the proof is forgotten');
set role authenticated;

-- Batch 3: invite codes are for leaders only
select pg_temp.act_as('00000000-0000-0000-0000-000000000007');
select pg_temp.expect_error($$select invite_code from public.communities$$, 'members cannot read invite codes');
select pg_temp.check((select count(*) from public.communities where name = 'Lotus Towers') = 1, 'members still see their community');
select pg_temp.act_as('00000000-0000-0000-0000-000000000005');
select pg_temp.check(public.my_invite_code() is not null, 'leaders get the invite code');

-- Leftover uploads
reset role;
insert into storage.objects (bucket_id, name, created_at) values
  ('listing-photos', '00000000-0000-0000-0000-000000000007/old-unused.jpg', now() - interval '2 days'),
  ('listing-photos', '00000000-0000-0000-0000-000000000007/new-unused.jpg', now()),
  ('listing-photos', '00000000-0000-0000-0000-000000000007/in-use.jpg', now() - interval '2 days'),
  ('listing-photos', '00000000-0000-0000-0000-000000000008/other-person.jpg', now() - interval '2 days');
set role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-000000000007');
insert into public.listings (title, price_egp, contact_phone, photo_paths) values ('Lamp', 100, '01111111117', array['00000000-0000-0000-0000-000000000007/in-use.jpg']);
select pg_temp.check((select array_agg(path) from public.my_orphan_files()) = array['00000000-0000-0000-0000-000000000007/old-unused.jpg'], 'only my old unused files are leftovers');

select pg_temp.act_as('');
set role anon;
select pg_temp.expect_error($$select * from public.worker_trade_stats$$, 'anonymous visitors cannot read stats');
select pg_temp.expect_error($$select * from public.questions$$, 'anonymous visitors cannot read questions');
select pg_temp.expect_error($$select * from public.listings$$, 'anonymous visitors cannot read listings');
select pg_temp.expect_error($$select * from public.events$$, 'anonymous visitors cannot read events');
select pg_temp.expect_error($$select * from public.community_by_invite('palm123')$$, 'anonymous visitors cannot look up invite codes');
select pg_temp.expect_error($$select id from public.communities$$, 'anonymous visitors cannot list communities');
select pg_temp.expect_error($$select id from public.trades$$, 'anonymous visitors cannot read trades');
select pg_temp.expect_error($$select id from public.topics$$, 'anonymous visitors cannot read topics');
select pg_temp.expect_error($$select * from public.my_orphan_files()$$, 'anonymous visitors cannot call privileged functions');
select pg_temp.expect_error($$select public.is_admin()$$, 'not even small helpers');

-- Consent history
reset role;
select pg_temp.check((select count(*) from public.consent_records where user_id = '00000000-0000-0000-0000-00000000000a') >= 1, 'signing up records the acceptance');
set role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select public.accept_terms('2026-12-beta');
select pg_temp.check((select version from public.consent_records order by id desc limit 1) = '2026-12-beta', 'accepting again records the new version');
select pg_temp.check(not exists (select 1 from public.consent_records where user_id <> '00000000-0000-0000-0000-000000000001'), 'people only see their own acceptances');
select pg_temp.expect_error($$insert into public.consent_records (user_id, version) values ('00000000-0000-0000-0000-000000000001', 'fake')$$, 'nobody writes acceptances directly');
select pg_temp.expect_error($$update public.consent_records set version = 'x'$$, 'nobody edits acceptances');
select pg_temp.act_as('');
set role anon;
select pg_temp.expect_error($$select * from public.consent_records$$, 'anonymous visitors cannot read acceptances');

-- 11. One provider, many communities
reset role;
select pg_temp.check(public.normalize_phone('٠١٠١٢٣٤٥٦٧٨') = '+201012345678', 'Arabic digits are read');
select pg_temp.check(public.normalize_phone('0020 101-234-5678') = '+201012345678', 'international form is read');
select pg_temp.check(public.normalize_phone('02 2345 6789') = '+20223456789', 'a Cairo landline is accepted');
select pg_temp.check(public.normalize_phone('03 456 7890') = '+2034567890', 'an Alexandria landline is accepted');
select pg_temp.check(public.normalize_phone('12345') is null, 'a short number is refused');
insert into auth.users (id) select ('00000000-0000-0000-0000-0000000001' || g)::uuid from generate_series(10, 19) g;
insert into public.profiles (id, full_name, phone, role, status, consented_at, consent_version)
  select ('00000000-0000-0000-0000-0000000001' || g)::uuid, 'Person ' || g, '0100000' || g || '00', 'owner', 'verified', now(), '2026-12'
  from generate_series(10, 19) g;
insert into public.communities (id, name, status, invite_code, share_ratings) values
  ('c1000000-0000-0000-0000-000000000001', 'Share One', 'active', 'share1', true),
  ('c1000000-0000-0000-0000-000000000002', 'Share Two', 'active', 'share2', true),
  ('c1000000-0000-0000-0000-000000000003', 'Share Three', 'active', 'share3', true),
  ('c1000000-0000-0000-0000-000000000004', 'Keeps To Itself', 'active', 'share4', false);
-- 110 leads Share One; 111 + 112 + 113 are in Share Two; 114 + 115 in Share Three; 116 in Keeps To Itself.
insert into public.memberships (community_id, user_id, role, status, building, unit_number) values
  ('c1000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000110', 'leader', 'verified', 'S1', '1'),
  ('c1000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000117', 'member', 'verified', 'S1', '2'),
  ('c1000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000111', 'leader', 'verified', 'S2', '1'),
  ('c1000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000112', 'member', 'verified', 'S2', '2'),
  ('c1000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000114', 'leader', 'verified', 'S3', '1'),
  ('c1000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000115', 'member', 'verified', 'S3', '2'),
  ('c1000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000116', 'leader', 'verified', 'S4', '1');
update public.profiles set current_community_id = m.community_id from public.memberships m
  where m.user_id = profiles.id and m.community_id::text like 'c1000000%';
set role authenticated;

select pg_temp.act_as('00000000-0000-0000-0000-000000000111');
insert into public.workers (id, name, phone) values ('11000000-0000-0000-0000-000000000002', 'Sayed electrician', '0101 234 5678');
insert into public.worker_trades values ('11000000-0000-0000-0000-000000000002', 2);
select pg_temp.check((select phone from public.workers where id = '11000000-0000-0000-0000-000000000002') = '+201012345678', 'phones are stored in one form');
select pg_temp.check(not exists (select 1 from public.provider_elsewhere('01012345678')), 'nothing elsewhere yet');
select pg_temp.expect_error($$insert into public.workers (name, phone) values ('Bad number', '12345')$$, 'a wrong number is refused');
select pg_temp.expect_error($$select * from public.providers$$, 'members cannot read providers');
select pg_temp.expect_error($$select * from public.provider_phones$$, 'members cannot read provider phones');
select pg_temp.act_as('00000000-0000-0000-0000-000000000114');
insert into public.workers (id, name, phone) values ('11000000-0000-0000-0000-000000000003', 'Am Sayed', '00201012345678');
select pg_temp.act_as('00000000-0000-0000-0000-000000000116');
insert into public.workers (id, name, phone) values ('11000000-0000-0000-0000-000000000004', 'Sayed', '+201012345678');
select pg_temp.act_as('00000000-0000-0000-0000-000000000110');
select pg_temp.check((select name from public.provider_elsewhere('٠١٠١٢٣٤٥٦٧٨')) = 'Sayed electrician', 'adding: the provider''s name is offered');
select pg_temp.check((select community_count from public.provider_elsewhere('01012345678')) = 2, 'adding: counted in the 2 sharing communities only');
select pg_temp.check((select trade_ids from public.provider_elsewhere('01012345678')) = array[2], 'adding: categories are offered');
insert into public.workers (id, name, phone) values ('11000000-0000-0000-0000-000000000001', 'Sayed the electrician', '+20 101 234 5678');
insert into public.worker_trades values ('11000000-0000-0000-0000-000000000001', 2);
insert into public.workers (id, name, phone) values ('11000000-0000-0000-0000-000000000005', 'Clinic', '02 2345 6789');
select pg_temp.check((select phone from public.workers where id = '11000000-0000-0000-0000-000000000005') = '+20223456789', 'a landline can be recommended');
reset role;
select pg_temp.check((select count(distinct provider_id) from public.workers where id::text like '11000000-0000-0000-0000-00000000000_' and id <> '11000000-0000-0000-0000-000000000005') = 1, 'one provider behind all four listings');
-- Reviews: two in Share Two, one in Share Three, one in the community that does not share.
insert into public.reviews (worker_id, author_id, community_id, trade_id, job_date, rating_overall, price_level, description, would_hire_again, status) values
  ('11000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000111', 'c1000000-0000-0000-0000-000000000002', 2, current_date - 30, 3, 'mid', 'Older review of the electrician, fine but slow work.', true, 'visible'),
  ('11000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000111', 'c1000000-0000-0000-0000-000000000002', 2, current_date - 3, 5, 'mid', 'Rewired the kitchen, very careful and on time.', true, 'visible'),
  ('11000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000112', 'c1000000-0000-0000-0000-000000000002', 2, current_date - 5, 4, 'mid', 'Fixed the lights in the garden, good price.', true, 'visible'),
  ('11000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000112', 'c1000000-0000-0000-0000-000000000002', 2, current_date - 1, 1, 'mid', 'This one is still waiting for approval by a leader.', false, 'pending'),
  ('11000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000116', 'c1000000-0000-0000-0000-000000000004', 2, current_date - 2, 1, 'mid', 'A review in the community that keeps to itself.', false, 'visible');
set role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-000000000117');
select pg_temp.check((select community_count from public.provider_summary('11000000-0000-0000-0000-000000000001')) = 2, 'page: recommended in 2 other communities');
select pg_temp.check((select overall from public.provider_summary('11000000-0000-0000-0000-000000000001')) is null, 'page: no stars from a single community');
reset role;
insert into public.reviews (worker_id, author_id, community_id, trade_id, job_date, rating_overall, price_level, description, would_hire_again, status) values
  ('11000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000115', 'c1000000-0000-0000-0000-000000000003', 2, current_date - 2, 3, 'mid', 'Came late but the work itself was done well.', true, 'visible');
set role authenticated;
select pg_temp.check((select reviewer_count from public.provider_summary('11000000-0000-0000-0000-000000000001')) = 3, 'page: each reviewer counts once, approved reviews only');
select pg_temp.check((select overall from public.provider_summary('11000000-0000-0000-0000-000000000001')) = 4.0, 'page: stars are the average of latest reviews');
select pg_temp.check(not exists (select 1 from public.provider_summary('11000000-0000-0000-0000-000000000002')), 'page: only for a recommendation in my community');
select pg_temp.act_as('00000000-0000-0000-0000-000000000116');
select pg_temp.check(not exists (select 1 from public.provider_summary('11000000-0000-0000-0000-000000000004')), 'a community that does not share sees nothing from others');
select pg_temp.check(not exists (select 1 from public.provider_elsewhere('01012345678')), 'nor when adding');
select pg_temp.act_as('00000000-0000-0000-0000-000000000117');
select pg_temp.expect_error($$select public.set_worker_link('11000000-0000-0000-0000-000000000001', false)$$, 'members cannot unlink');
select pg_temp.act_as('00000000-0000-0000-0000-000000000110');
select pg_temp.expect_error($$select public.set_worker_link('11000000-0000-0000-0000-000000000002', false)$$, 'leaders cannot unlink in another community');
select public.set_worker_link('11000000-0000-0000-0000-000000000001', false);
select pg_temp.check(not exists (select 1 from public.provider_summary('11000000-0000-0000-0000-000000000001')), 'a listing kept apart shows nothing from others');
select pg_temp.act_as('00000000-0000-0000-0000-000000000112');
select pg_temp.check((select community_count from public.provider_summary('11000000-0000-0000-0000-000000000002')) = 1, 'and is not counted by others');
select pg_temp.act_as('00000000-0000-0000-0000-000000000110');
select public.set_worker_link('11000000-0000-0000-0000-000000000001', true);
select pg_temp.check((select community_count from public.provider_summary('11000000-0000-0000-0000-000000000001')) = 2, 'linking back restores it');
reset role;
select pg_temp.check((select provider_id from public.workers where id = '11000000-0000-0000-0000-000000000001') = (select provider_id from public.workers where id = '11000000-0000-0000-0000-000000000002'), 'linked back to the same provider');
select set_config('test.clinic_provider', (select provider_id::text from public.workers where id = '11000000-0000-0000-0000-000000000005'), false);
set role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-000000000110');
select public.update_worker('11000000-0000-0000-0000-000000000005', 'Clinic', '02 2345 0000', array[1]);
reset role;
select pg_temp.check(not exists (select 1 from public.providers where id = current_setting('test.clinic_provider')::uuid), 'a provider nobody lists any more is removed');
select pg_temp.check(exists (select 1 from public.provider_phones where phone = '+20223450000'), 'the new number has its provider');
set role authenticated;
select pg_temp.expect_error($$select public.update_worker('11000000-0000-0000-0000-000000000005', 'Clinic', '0101 234 5678', array[1])$$, 'cannot take another recommendation''s phone, in any form');

-- 12. Adding a recommendation and its first review in one step
set role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-000000000117');
select set_config('test.w12', public.add_worker_with_review('Hany painter', '0111 222 3344', array[4, 5], 4, current_date - 3,
  5, null, null, null, null, 'mid', 2500, 'Painted the whole flat in four days, clean and careful.', true,
  array['00000000-0000-0000-0000-000000000117/a.jpg'], array[repeat('a', 64)])::text, false);
select pg_temp.check((select count(*) from public.worker_trades where worker_id = current_setting('test.w12')::uuid) = 2, 'one step: categories saved');
select pg_temp.check((select status from public.reviews where worker_id = current_setting('test.w12')::uuid and author_id = auth.uid()) = 'pending', 'one step: the review waits for approval');
select pg_temp.check((select count(*) from public.review_photos ph join public.reviews r on r.id = ph.review_id where r.worker_id = current_setting('test.w12')::uuid) = 1, 'one step: photos saved');
select pg_temp.expect_error($$select public.add_worker_with_review('Hany again', '01112223344', array[4], 4, current_date, 4, null, null, null, null, 'mid', null,
  'Another try with the same phone number as before.', true, array['00000000-0000-0000-0000-000000000117/b.jpg'], array[repeat('b', 64)])$$, 'one step: a number already listed here is refused');
select pg_temp.expect_error($$select public.add_worker_with_review('Short text', '01112229999', array[4], 4, current_date, 4, null, null, null, null, 'mid', null,
  'Too short', true, array['00000000-0000-0000-0000-000000000117/c.jpg'], array[repeat('c', 64)])$$, 'one step: a bad review saves nothing');
select pg_temp.check(not exists (select 1 from public.workers where phone = '+201112229999'), 'one step: no recommendation without its review');
select pg_temp.expect_error($$select public.add_worker_with_review('Someone', '01112228888', array[4], 4, current_date, 4, null, null, null, null, 'mid', null,
  'Using a photo from another member''s folder here.', true, array['00000000-0000-0000-0000-000000000110/x.jpg'], array[repeat('d', 64)])$$, 'one step: only my own photos');
select set_config('test.w12b', public.add_worker_with_review('No photo', '01112227777', array[4], 4, current_date, 4, null, null, null, null, 'mid', null,
  'A review with no photo attached to it at all.', true, array[]::text[], array[]::text[])::text, false);
select pg_temp.check(exists (select 1 from public.reviews where worker_id = current_setting('test.w12b')::uuid), 'one step: photos are optional');
select pg_temp.expect_error($$select public.add_worker_with_review('Seven photos', '01112227778', array[4], 4, current_date, 4, null, null, null, null, 'mid', null,
  'Seven photos is one more than allowed for a review.', true,
  array(select '00000000-0000-0000-0000-000000000117/p' || g || '.jpg' from generate_series(1, 7) g),
  array(select repeat('a', 64) from generate_series(1, 7)))$$, 'one step: at most 6 photos');
select pg_temp.expect_error($$select public.add_worker_with_review('Wrong trade', '01112226666', array[4], 9, current_date, 4, null, null, null, null, 'mid', null,
  'The review category is not one of the chosen ones.', true, array['00000000-0000-0000-0000-000000000117/e.jpg'], array[repeat('e', 64)])$$, 'one step: review category must be one of the chosen');
select pg_temp.act_as('00000000-0000-0000-0000-000000000118');
select pg_temp.expect_error($$select public.add_worker_with_review('Not a member', '01112225555', array[4], 4, current_date, 4, null, null, null, null, 'mid', null,
  'Someone who is not a verified member tries this.', true, array['00000000-0000-0000-0000-000000000118/f.jpg'], array[repeat('f', 64)])$$, 'one step: members only');

-- 13. Trusted list, helpful votes and price ranges
reset role;
update public.reviews set status = 'visible' where worker_id = current_setting('test.w12')::uuid;
set role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-000000000110');
insert into public.saved_workers (user_id, worker_id) values (auth.uid(), current_setting('test.w12')::uuid);
select pg_temp.check((select count(*) from public.saved_workers) = 1, 'trusted list: saved');
select pg_temp.expect_error($$insert into public.saved_workers (user_id, worker_id) values ('00000000-0000-0000-0000-000000000117', current_setting('test.w12')::uuid)$$, 'trusted list: only for myself');
select set_config('test.r12', (select id::text from public.reviews where worker_id = current_setting('test.w12')::uuid limit 1), false);
insert into public.review_votes (review_id, user_id) values (current_setting('test.r12')::uuid, auth.uid());
select pg_temp.check((select helpful_count from public.reviews where id = current_setting('test.r12')::uuid) = 1, 'helpful: counted');
select pg_temp.check((select status from public.reviews where id = current_setting('test.r12')::uuid) = 'visible', 'helpful: a vote does not send the review back for approval');
select pg_temp.expect_error($$insert into public.review_votes (review_id, user_id) values (current_setting('test.r12')::uuid, auth.uid())$$, 'helpful: one vote each');
delete from public.review_votes where review_id = current_setting('test.r12')::uuid;
select pg_temp.check((select helpful_count from public.reviews where id = current_setting('test.r12')::uuid) = 0, 'helpful: vote taken back');
select pg_temp.act_as('00000000-0000-0000-0000-000000000117');
select pg_temp.check((select count(*) from public.saved_workers) = 0, 'trusted list: private to its owner');
select pg_temp.expect_error($$insert into public.review_votes (review_id, user_id) values (current_setting('test.r12')::uuid, auth.uid())$$, 'helpful: not on my own review');
select pg_temp.check((select count(*) from public.trade_price_ranges()) = 0, 'prices: hidden until 3 people gave an amount');
select pg_temp.act_as('00000000-0000-0000-0000-000000000118');
select pg_temp.check((select count(*) from public.trade_price_ranges()) = 0, 'prices: members only');

-- 14. Provider requests: anyone can ask; only platform admins see them and can hide the provider everywhere
reset role;
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-000000000110';
set role anon;
select public.submit_provider_request('0111 222 3344', 'Hany', 'remove', 'Please remove my number');
select public.submit_provider_request('01099998888', 'Nobody', 'correct', '');
select pg_temp.expect_error($$select public.submit_provider_request('123', 'Hany', 'remove', '')$$, 'provider request: phone must be valid');
select pg_temp.expect_error($$select public.submit_provider_request('01112223344', 'Hany', 'delete', '')$$, 'provider request: kind must be known');
select pg_temp.expect_error($$select * from public.provider_requests$$, 'provider request: anon cannot read requests');
select pg_temp.expect_error($$select * from public.list_provider_requests()$$, 'provider request: anon cannot list');
select public.submit_provider_request('01112223344', 'Hany', 'review', '');
select public.submit_provider_request('+20 111 222 3344', 'Hany', 'correct', 'New number soon');
select pg_temp.expect_error($$select public.submit_provider_request('01112223344', 'Hany', 'review', '')$$, 'provider request: 3 a day per number');
reset role;
select set_config('test.pr', (select id::text from public.provider_requests where kind = 'remove'), false);
set role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-000000000117');
select pg_temp.check((select count(*) from public.list_provider_requests()) = 0, 'provider request: members see nothing');
select pg_temp.expect_error($$select * from public.provider_requests$$, 'provider request: members cannot read the table');
select pg_temp.expect_error($$select public.set_provider_hidden(current_setting('test.pr')::uuid, true)$$, 'provider request: members cannot hide');
select pg_temp.act_as('00000000-0000-0000-0000-000000000110');
select pg_temp.check((select count(*) from public.list_provider_requests()) = 4, 'provider request: platform admin sees all');
select pg_temp.check((select jsonb_array_length(listings) from public.list_provider_requests() where id = current_setting('test.pr')::uuid) = 1, 'provider request: matched to the listing');
select pg_temp.check((select count(*) from public.worker_trade_stats where worker_id = current_setting('test.w12')::uuid) > 0, 'hide: listed before');
select pg_temp.check(public.set_provider_hidden(current_setting('test.pr')::uuid, true) = 1, 'hide: one listing hidden');
select pg_temp.check((select count(*) from public.workers where id = current_setting('test.w12')::uuid) = 0, 'hide: page gone for members');
select pg_temp.check((select count(*) from public.worker_trade_stats where worker_id = current_setting('test.w12')::uuid) = 0, 'hide: gone from lists and stars');
select pg_temp.check((select hidden from public.list_provider_requests() where id = current_setting('test.pr')::uuid), 'hide: admin sees it hidden');
select public.set_provider_hidden(current_setting('test.pr')::uuid, false);
select pg_temp.check((select count(*) from public.workers where id = current_setting('test.w12')::uuid) = 1, 'hide: shown again');
select public.decide_provider_request(current_setting('test.pr')::uuid, 'done', 'Called, confirmed');
select pg_temp.check((select status from public.list_provider_requests() where id = current_setting('test.pr')::uuid) = 'done', 'provider request: marked done');

-- 15. Share to my other communities: each copy follows that community's rules
reset role;
insert into public.memberships (community_id, user_id, role, status, building, unit_number) values
  ('c1000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000117', 'member', 'verified', 'S2', '9');
set role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-000000000117');
select pg_temp.check(public.is_member_of('c1000000-0000-0000-0000-000000000002'), 'share: member of the second community');
select pg_temp.check(not public.is_member_of('c1000000-0000-0000-0000-000000000004'), 'share: not a member of others');
insert into public.listings (title, contact_phone, photo_paths) values ('Shared sofa', '01001234567', array['00000000-0000-0000-0000-000000000117/sofa.jpg']);
select set_config('test.l15', (select id::text from public.listings where title = 'Shared sofa'), false);
select set_config('test.l15b', public.share_listing(current_setting('test.l15')::uuid, 'c1000000-0000-0000-0000-000000000002',
  array['00000000-0000-0000-0000-000000000117/sofa-copy.jpg'])::text, false);
select pg_temp.expect_error($$select public.share_listing(current_setting('test.l15')::uuid, 'c1000000-0000-0000-0000-000000000004', '{}')$$, 'share: only to my communities');
select pg_temp.expect_error($$select public.share_listing(current_setting('test.l15')::uuid, 'c1000000-0000-0000-0000-000000000001', '{}')$$, 'share: not into the same community');
select pg_temp.expect_error($$select public.share_listing(current_setting('test.l15')::uuid, 'c1000000-0000-0000-0000-000000000002',
  array['00000000-0000-0000-0000-000000000117/sofa.jpg'])$$, 'share: photos must be new copies');
select pg_temp.expect_error($$select public.share_listing(current_setting('test.l15')::uuid, 'c1000000-0000-0000-0000-000000000002',
  array['00000000-0000-0000-0000-000000000110/x.jpg'])$$, 'share: only my own photos');
select pg_temp.check((select count(*) from public.listings where id = current_setting('test.l15b')::uuid) = 0, 'share: the copy is not in the open community');
insert into public.events (kind, title) values ('campaign', 'Shared drive');
select set_config('test.e15', (select id::text from public.events where title = 'Shared drive'), false);
select set_config('test.e15b', public.share_event(current_setting('test.e15')::uuid, 'c1000000-0000-0000-0000-000000000002', null)::text, false);
select set_config('test.w15', public.share_review(current_setting('test.r12')::uuid, 'c1000000-0000-0000-0000-000000000002', '{}', '{}')::text, false);
select public.share_review(current_setting('test.r12')::uuid, 'c1000000-0000-0000-0000-000000000002', '{}', '{}');
select pg_temp.act_as('00000000-0000-0000-0000-000000000112');
select pg_temp.check((select title from public.listings where id = current_setting('test.l15b')::uuid) = 'Shared sofa', 'share: listing copy in the other community');
select pg_temp.check((select count(*) from public.events where id = current_setting('test.e15b')::uuid) = 0, 'share: event copy waits for that community''s leaders');
select pg_temp.act_as('00000000-0000-0000-0000-000000000111');
select pg_temp.check((select status from public.events where id = current_setting('test.e15b')::uuid) = 'pending', 'share: leaders there see it pending');
select pg_temp.check((select count(*) from public.workers where phone = '+201112223344') = 1, 'share: one provider listing there, not two');
select pg_temp.check((select count(*) from public.reviews where worker_id = current_setting('test.w15')::uuid and author_id = '00000000-0000-0000-0000-000000000117' and status = 'pending') = 2,
  'share: review copies wait for approval');
select pg_temp.check(exists (select 1 from public.worker_trades where worker_id = current_setting('test.w15')::uuid and trade_id = 4), 'share: category carried over');
select pg_temp.check((select community_id from public.workers where id = current_setting('test.w15')::uuid) = 'c1000000-0000-0000-0000-000000000002', 'share: provider listed in that community');
reset role;
update public.workers set hidden_at = now() where id = current_setting('test.w15')::uuid;
set role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-000000000117');
select pg_temp.check(public.share_review(current_setting('test.r12')::uuid, 'c1000000-0000-0000-0000-000000000002', '{}', '{}') is null, 'share: skipped where the provider is hidden');
select pg_temp.act_as('00000000-0000-0000-0000-000000000112');
select pg_temp.expect_error($$select public.share_listing(current_setting('test.l15')::uuid, 'c1000000-0000-0000-0000-000000000002', '{}')$$, 'share: only my own posts');

reset role;
\echo ALL CHECKS PASSED
