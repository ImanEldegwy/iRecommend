-- Important dates: the school calendar (holidays, breaks, exams, parents' days, school events) kept by leaders.
-- Separate from Events (which members post and book): these are fixed dates from the school or the office.
-- Verified members read them; only leaders add, edit or remove them.

create table if not exists public.community_dates (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null default public.current_community() references public.communities (id) on delete cascade,
  title text not null check (char_length(title) between 2 and 120),
  kind text not null default 'event' check (kind in ('holiday', 'break', 'exam', 'assessment', 'parents', 'event', 'staff', 'term')),
  starts_on date not null,
  ends_on date,
  note text check (note is null or char_length(note) <= 200),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  check (ends_on is null or ends_on >= starts_on)
);
create index if not exists community_dates_community_idx on public.community_dates (community_id, starts_on);

alter table public.community_dates enable row level security;
drop policy if exists community_dates_select on public.community_dates;
create policy community_dates_select on public.community_dates for select using (
  community_id = public.current_community() and public.is_verified()
);
drop policy if exists community_dates_insert on public.community_dates;
create policy community_dates_insert on public.community_dates for insert with check (
  community_id = public.current_community() and public.is_admin()
);
drop policy if exists community_dates_update on public.community_dates;
create policy community_dates_update on public.community_dates for update
  using (community_id = public.current_community() and public.is_admin())
  with check (community_id = public.current_community() and public.is_admin());
drop policy if exists community_dates_delete on public.community_dates;
create policy community_dates_delete on public.community_dates for delete using (
  community_id = public.current_community() and public.is_admin()
);
revoke all on public.community_dates from anon;
grant select, insert, update, delete on public.community_dates to authenticated;

notify pgrst, 'reload schema';
