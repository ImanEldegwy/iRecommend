-- Important numbers: the community's official contacts (management office, security, maintenance, school office ...).
-- Separate from recommendations: only leaders add, edit or remove them; verified members can read them.

create table if not exists public.community_contacts (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null default public.current_community() references public.communities (id) on delete cascade,
  section text not null check (section in (
    'emergency', 'management', 'security', 'maintenance', 'facility', 'clubhouse', 'developer', 'utilities',
    'school_office', 'admissions', 'accounts', 'transport', 'clinic', 'activities', 'other')),
  name text not null check (char_length(name) between 2 and 80),
  note text check (note is null or char_length(note) <= 200),
  phone text not null check (phone ~ '^\+?[0-9]{3,15}$'),
  hours text check (hours is null or char_length(hours) <= 80),
  pinned boolean not null default false,
  sort int not null default 100,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists community_contacts_community_idx on public.community_contacts (community_id, section, sort);

create or replace function public.community_contacts_touch() returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function public.community_contacts_touch() from public, anon, authenticated;
drop trigger if exists community_contacts_touch on public.community_contacts;
create trigger community_contacts_touch before update on public.community_contacts
  for each row execute function public.community_contacts_touch();

alter table public.community_contacts enable row level security;
drop policy if exists community_contacts_select on public.community_contacts;
create policy community_contacts_select on public.community_contacts for select using (
  community_id = public.current_community() and public.is_verified()
);
drop policy if exists community_contacts_insert on public.community_contacts;
create policy community_contacts_insert on public.community_contacts for insert with check (
  community_id = public.current_community() and public.is_admin()
);
drop policy if exists community_contacts_update on public.community_contacts;
create policy community_contacts_update on public.community_contacts for update
  using (community_id = public.current_community() and public.is_admin())
  with check (community_id = public.current_community() and public.is_admin());
drop policy if exists community_contacts_delete on public.community_contacts;
create policy community_contacts_delete on public.community_contacts for delete using (
  community_id = public.current_community() and public.is_admin()
);

revoke all on public.community_contacts from anon;
grant select, insert, update, delete on public.community_contacts to authenticated;

-- "Number not working?": a member flags a contact once; leaders see the count and fixing the contact clears it.
create table if not exists public.contact_flags (
  contact_id uuid not null references public.community_contacts (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (contact_id, user_id)
);
alter table public.contact_flags enable row level security;
drop policy if exists contact_flags_select on public.contact_flags;
create policy contact_flags_select on public.contact_flags for select using (
  user_id = auth.uid()
  or (public.is_admin() and exists (select 1 from public.community_contacts c where c.id = contact_id and c.community_id = public.current_community()))
);
drop policy if exists contact_flags_insert on public.contact_flags;
create policy contact_flags_insert on public.contact_flags for insert with check (
  user_id = auth.uid() and public.is_verified()
  and exists (select 1 from public.community_contacts c where c.id = contact_id and c.community_id = public.current_community())
);
drop policy if exists contact_flags_delete on public.contact_flags;
create policy contact_flags_delete on public.contact_flags for delete using (
  user_id = auth.uid()
  or (public.is_admin() and exists (select 1 from public.community_contacts c where c.id = contact_id and c.community_id = public.current_community()))
);
revoke all on public.contact_flags from anon;
grant select, insert, delete on public.contact_flags to authenticated;

-- Editing a contact means a leader looked at it: earlier "not working" flags are cleared.
create or replace function public.community_contacts_clear_flags() returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from public.contact_flags where contact_id = new.id;
  return new;
end;
$$;
revoke execute on function public.community_contacts_clear_flags() from public, anon, authenticated;
drop trigger if exists community_contacts_clear_flags on public.community_contacts;
create trigger community_contacts_clear_flags after update on public.community_contacts
  for each row execute function public.community_contacts_clear_flags();

-- Short notices from the office ("water cut Tuesday 10 to 2"), shown on top of Important numbers until their end date.
create table if not exists public.community_notices (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null default public.current_community() references public.communities (id) on delete cascade,
  body text not null check (char_length(body) between 3 and 300),
  ends_on date,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists community_notices_community_idx on public.community_notices (community_id, created_at desc);
alter table public.community_notices enable row level security;
drop policy if exists community_notices_select on public.community_notices;
create policy community_notices_select on public.community_notices for select using (
  community_id = public.current_community() and public.is_verified()
  and (ends_on is null or ends_on >= (now() at time zone 'Africa/Cairo')::date or public.is_admin())
);
drop policy if exists community_notices_insert on public.community_notices;
create policy community_notices_insert on public.community_notices for insert with check (
  community_id = public.current_community() and public.is_admin()
);
drop policy if exists community_notices_delete on public.community_notices;
create policy community_notices_delete on public.community_notices for delete using (
  community_id = public.current_community() and public.is_admin()
);
revoke all on public.community_notices from anon;
grant select, insert, delete on public.community_notices to authenticated;

notify pgrst, 'reload schema';
