-- Events and campaigns on the community home page.
-- kind = 'event': a member's business event (bazaar, exhibition, offer) with a date.
-- kind = 'campaign': a community campaign or donation drive, optionally with an end date.
-- Posts go live straight away; leaders can hide anything inappropriate.

create table public.events (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null default public.current_community() references public.communities (id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('event', 'campaign')),
  title text not null check (char_length(title) between 3 and 120),
  description text check (description is null or char_length(description) <= 3000),
  location text check (location is null or char_length(location) <= 200),
  starts_at timestamptz,
  ends_at timestamptz,
  how_to_help text check (how_to_help is null or char_length(how_to_help) <= 1000),
  contact_phone text check (contact_phone is null or contact_phone ~ '^\+?[0-9]{8,15}$'),
  link_url text check (link_url is null or (link_url ~ '^https://' and char_length(link_url) <= 500)),
  photo_path text,
  status text not null default 'visible' check (status in ('visible', 'cancelled', 'hidden')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (kind <> 'event' or starts_at is not null),
  check (ends_at is null or starts_at is null or ends_at >= starts_at),
  foreign key (community_id, author_id) references public.memberships (community_id, user_id) on delete cascade
);
create index events_community_idx on public.events (community_id, kind, starts_at);

alter table public.events enable row level security;

create policy events_select on public.events for select using (
  community_id = public.current_community() and (status <> 'hidden' or public.is_admin())
);
create policy events_insert on public.events for insert with check (
  community_id = public.current_community() and author_id = auth.uid() and status = 'visible'
  and (photo_path is null or split_part(photo_path, '/', 1) = auth.uid()::text)
);
create policy events_update on public.events for update
  using (community_id = public.current_community() and (author_id = auth.uid() or public.is_admin()))
  with check (community_id = public.current_community() and (author_id = auth.uid() or public.is_admin()));
create policy events_delete on public.events for delete using (
  community_id = public.current_community() and (author_id = auth.uid() or public.is_admin())
);

-- Authors edit or cancel their own post but cannot move it, take it over, or undo a leader hiding it.
create or replace function public.guard_event_update()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.community_id <> old.community_id or new.author_id <> old.author_id
     or new.kind <> old.kind or new.created_at <> old.created_at then
    raise exception 'This cannot be changed';
  end if;
  if not public.is_admin() and (new.status = 'hidden' or old.status = 'hidden') and new.status <> old.status then
    raise exception 'Only leaders can hide or show posts';
  end if;
  if not public.is_admin() and new.photo_path is distinct from old.photo_path and new.photo_path is not null
     and split_part(new.photo_path, '/', 1) <> auth.uid()::text then
    raise exception 'Photos must be your own';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
create trigger events_guard before update on public.events
  for each row execute function public.guard_event_update();

revoke all on public.events from anon;
revoke update on public.events from authenticated;
grant update (title, description, location, starts_at, ends_at, how_to_help, contact_phone, link_url, photo_path, status)
  on public.events to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-photos', 'event-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "event photos: upload to own folder" on storage.objects for insert with check (
  bucket_id = 'event-photos' and public.is_verified() and (storage.foldername(name))[1] = auth.uid()::text
);
create policy "event photos: delete own" on storage.objects for delete using (
  bucket_id = 'event-photos' and (storage.foldername(name))[1] = auth.uid()::text
);
create policy "event photos: read" on storage.objects for select using (
  bucket_id = 'event-photos' and (
    (storage.foldername(name))[1] = auth.uid()::text
    or exists (select 1 from public.events e where e.photo_path = name)
  )
);

notify pgrst, 'reload schema';
