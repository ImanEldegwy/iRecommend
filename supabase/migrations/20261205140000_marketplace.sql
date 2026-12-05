-- Marketplace: members of a community sell (or give away) things to their neighbors.
-- Listings go live straight away; leaders can hide anything inappropriate.

create table public.listings (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null default public.current_community() references public.communities (id) on delete cascade,
  seller_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 3 and 120),
  description text check (description is null or char_length(description) <= 2000),
  price_egp int check (price_egp is null or price_egp between 0 and 10000000),
  condition text check (condition in ('new', 'like_new', 'used')),
  contact_phone text not null check (contact_phone ~ '^\+?[0-9]{8,15}$'),
  photo_paths text[] not null default '{}' check (cardinality(photo_paths) <= 5),
  status text not null default 'available' check (status in ('available', 'reserved', 'sold', 'hidden')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (community_id, seller_id) references public.memberships (community_id, user_id) on delete cascade
);
create index listings_community_idx on public.listings (community_id, created_at desc);

alter table public.listings enable row level security;

create policy listings_select on public.listings for select using (
  community_id = public.current_community()
  and (status <> 'hidden' or public.is_admin())
);
create policy listings_insert on public.listings for insert with check (
  community_id = public.current_community() and seller_id = auth.uid() and status = 'available'
  and not exists (select 1 from unnest(photo_paths) p where split_part(p, '/', 1) <> auth.uid()::text)
);
create policy listings_update on public.listings for update
  using (community_id = public.current_community() and (seller_id = auth.uid() or public.is_admin()))
  with check (community_id = public.current_community() and (seller_id = auth.uid() or public.is_admin()));
create policy listings_delete on public.listings for delete using (
  community_id = public.current_community() and (seller_id = auth.uid() or public.is_admin())
);

-- Sellers change their own listing but cannot move it, take it over, or undo a leader hiding it.
create or replace function public.guard_listing_update()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.community_id <> old.community_id or new.seller_id <> old.seller_id or new.created_at <> old.created_at then
    raise exception 'This cannot be changed';
  end if;
  if not public.is_admin() and (new.status = 'hidden' or old.status = 'hidden') and new.status <> old.status then
    raise exception 'Only leaders can hide or show listings';
  end if;
  if not public.is_admin() and new.photo_paths is distinct from old.photo_paths
     and exists (select 1 from unnest(new.photo_paths) p where split_part(p, '/', 1) <> auth.uid()::text) then
    raise exception 'Photos must be your own';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
create trigger listings_guard before update on public.listings
  for each row execute function public.guard_listing_update();

revoke all on public.listings from anon;
revoke update on public.listings from authenticated;
grant update (title, description, price_egp, condition, contact_phone, photo_paths, status) on public.listings to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('listing-photos', 'listing-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "listing photos: upload to own folder" on storage.objects for insert with check (
  bucket_id = 'listing-photos' and public.is_verified() and (storage.foldername(name))[1] = auth.uid()::text
);
create policy "listing photos: delete own" on storage.objects for delete using (
  bucket_id = 'listing-photos' and (storage.foldername(name))[1] = auth.uid()::text
);
-- Readable by the uploader, and by anyone who can see a listing that uses the photo.
create policy "listing photos: read" on storage.objects for select using (
  bucket_id = 'listing-photos' and (
    (storage.foldername(name))[1] = auth.uid()::text
    or exists (select 1 from public.listings l where name = any (l.photo_paths))
  )
);

notify pgrst, 'reload schema';
