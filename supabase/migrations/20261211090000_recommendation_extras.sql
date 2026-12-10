-- Recommendation extras (Iman, 2026-12-10): a member's own trusted list, "helpful" votes on reviews,
-- and typical prices per category. Badges, freshness and sharing need no tables.

-- ---------------------------------------------------------------------------
-- My trusted list: recommendations a member saved, only visible to that member.
-- ---------------------------------------------------------------------------
create table if not exists public.saved_workers (
  user_id uuid not null references public.profiles (id) on delete cascade,
  worker_id uuid not null references public.workers (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, worker_id)
);
alter table public.saved_workers enable row level security;
drop policy if exists saved_select on public.saved_workers;
drop policy if exists saved_insert on public.saved_workers;
drop policy if exists saved_delete on public.saved_workers;
create policy saved_select on public.saved_workers for select using (user_id = auth.uid());
create policy saved_insert on public.saved_workers for insert with check (
  user_id = auth.uid() and public.is_verified()
  and exists (select 1 from public.workers w where w.id = worker_id and w.community_id = public.current_community())
);
create policy saved_delete on public.saved_workers for delete using (user_id = auth.uid());
grant select, insert, delete on public.saved_workers to authenticated;

-- ---------------------------------------------------------------------------
-- "Helpful" votes: one per member per review, not on your own review. The count lives on the review.
-- ---------------------------------------------------------------------------
alter table public.reviews add column if not exists helpful_count int not null default 0;
-- Reviews use column grants (see 20261203000000_init.sql); members may read the count.
grant select (helpful_count) on public.reviews to authenticated;

-- A vote is not an edit: same as 20261203110000_review_approval.sql, but helpful_count changes are ignored
-- (otherwise a vote would mark the review edited and send it back to the approval queue).
create or replace function public.keep_review_history()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (to_jsonb(old) - 'status' - 'edited_at' - 'moderation_note' - 'moderated_by' - 'moderated_at' - 'helpful_count')
     is distinct from (to_jsonb(new) - 'status' - 'edited_at' - 'moderation_note' - 'moderated_by' - 'moderated_at' - 'helpful_count') then
    insert into public.review_edits (review_id, previous) values (old.id, to_jsonb(old));
    new.edited_at := now();
    if not public.is_admin() and old.status in ('visible', 'rejected') then
      new.status := 'pending';
      new.moderation_note := null;
    end if;
  end if;
  return new;
end;
$$;

create table if not exists public.review_votes (
  review_id uuid not null references public.reviews (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (review_id, user_id)
);
alter table public.review_votes enable row level security;
drop policy if exists votes_select on public.review_votes;
drop policy if exists votes_insert on public.review_votes;
drop policy if exists votes_delete on public.review_votes;
create policy votes_select on public.review_votes for select using (user_id = auth.uid());
create policy votes_insert on public.review_votes for insert with check (
  user_id = auth.uid() and public.is_verified()
  and exists (
    select 1 from public.reviews r
    where r.id = review_id and r.status = 'visible' and r.community_id = public.current_community() and r.author_id <> auth.uid()
  )
);
create policy votes_delete on public.review_votes for delete using (user_id = auth.uid());
grant select, insert, delete on public.review_votes to authenticated;

create or replace function public.review_votes_count() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    update public.reviews set helpful_count = helpful_count + 1 where id = new.review_id;
  else
    update public.reviews set helpful_count = greatest(helpful_count - 1, 0) where id = old.review_id;
  end if;
  return null;
end;
$$;
revoke execute on function public.review_votes_count() from public, anon, authenticated;
drop trigger if exists review_votes_count on public.review_votes;
create trigger review_votes_count after insert or delete on public.review_votes
  for each row execute function public.review_votes_count();

-- ---------------------------------------------------------------------------
-- Typical prices per category in the open community: the middle half of amounts paid in the last two years,
-- rounded to 50 EGP, once at least 3 different members gave one. Single amounts are never returned.
-- ---------------------------------------------------------------------------
create or replace function public.trade_price_ranges()
returns table (trade_id int, low int, high int, people int)
language sql stable security definer set search_path = public as $$
  select r.trade_id,
         (round(percentile_cont(0.25) within group (order by r.amount_egp) / 50) * 50)::int,
         (round(percentile_cont(0.75) within group (order by r.amount_egp) / 50) * 50)::int,
         count(distinct r.author_id)::int
  from public.reviews r
  where public.is_verified()
    and r.community_id = public.current_community()
    and r.status = 'visible' and r.amount_egp is not null
    and r.job_date >= current_date - interval '2 years'
  group by r.trade_id
  having count(distinct r.author_id) >= 3
$$;
revoke execute on function public.trade_price_ranges() from public, anon;
grant execute on function public.trade_price_ranges() to authenticated;

notify pgrst, 'reload schema';
