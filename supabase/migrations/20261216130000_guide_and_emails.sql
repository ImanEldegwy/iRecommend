-- 1) Important numbers can hold an email instead of (or as well as) a phone, for school offices that answer by email.
-- 2) Guide (دليل): short questions and answers from the community's rules or the school's parents' handbook.
--    Verified members read them; only leaders add, edit or remove them.

alter table public.community_contacts add column if not exists email text;
alter table public.community_contacts drop constraint if exists community_contacts_email_check;
alter table public.community_contacts add constraint community_contacts_email_check
  check (email is null or (char_length(email) <= 120 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'));
alter table public.community_contacts alter column phone drop not null;
alter table public.community_contacts drop constraint if exists community_contacts_phone_or_email;
alter table public.community_contacts add constraint community_contacts_phone_or_email check (phone is not null or email is not null);

create table if not exists public.community_guide (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null default public.current_community() references public.communities (id) on delete cascade,
  topic text not null default 'other' check (topic in (
    'timings', 'absence', 'health', 'uniform', 'devices', 'transport', 'homework', 'celebrations', 'grades', 'contact', 'rules', 'other')),
  question text not null check (char_length(question) between 3 and 160),
  answer text not null check (char_length(answer) between 3 and 1500),
  sort int not null default 100,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists community_guide_community_idx on public.community_guide (community_id, topic, sort);

create or replace function public.community_guide_touch() returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function public.community_guide_touch() from public, anon, authenticated;
drop trigger if exists community_guide_touch on public.community_guide;
create trigger community_guide_touch before update on public.community_guide
  for each row execute function public.community_guide_touch();

alter table public.community_guide enable row level security;
drop policy if exists community_guide_select on public.community_guide;
create policy community_guide_select on public.community_guide for select using (
  community_id = public.current_community() and public.is_verified()
);
drop policy if exists community_guide_insert on public.community_guide;
create policy community_guide_insert on public.community_guide for insert with check (
  community_id = public.current_community() and public.is_admin()
);
drop policy if exists community_guide_update on public.community_guide;
create policy community_guide_update on public.community_guide for update
  using (community_id = public.current_community() and public.is_admin())
  with check (community_id = public.current_community() and public.is_admin());
drop policy if exists community_guide_delete on public.community_guide;
create policy community_guide_delete on public.community_guide for delete using (
  community_id = public.current_community() and public.is_admin()
);
revoke all on public.community_guide from anon;
grant select, insert, update, delete on public.community_guide to authenticated;

notify pgrst, 'reload schema';
