-- Book a marketplace item.
--
-- A neighbor taps "Book it" on a listing, with an optional note and the number the seller can reach them on.
-- The seller gets a notification and sees every booking request on the listing. Accepting one marks the item
-- Reserved for that buyer and turns the other requests down; each buyer is told the answer. Buyer and seller
-- then see each other's WhatsApp and Call buttons. A buyer can cancel; cancelling an accepted booking makes
-- the item available again.

alter table public.notifications add column listing_id uuid references public.listings (id) on delete cascade;
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('new_question', 'new_answer', 'event_invite', 'best_answer',
                  'listing_booking', 'booking_accepted', 'booking_declined', 'booking_cancelled'));
alter table public.notifications drop constraint if exists notifications_target_check;
alter table public.notifications add constraint notifications_target_check
  check (question_id is not null or event_id is not null or listing_id is not null);
create index notifications_listing_idx on public.notifications (listing_id) where listing_id is not null;

create table public.listing_bookings (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  buyer_id uuid not null references public.profiles (id) on delete cascade,
  note text check (note is null or char_length(note) <= 300),
  buyer_phone text not null check (buyer_phone ~ '^\+?[0-9]{8,15}$'),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (listing_id, buyer_id)
);
create index listing_bookings_buyer_idx on public.listing_bookings (buyer_id);

alter table public.listing_bookings enable row level security;
-- Buyers read their own bookings. Sellers read bookings through listing_bookings_list(). Writes go through the
-- functions below.
create policy listing_bookings_select on public.listing_bookings for select using (buyer_id = auth.uid());
revoke all on public.listing_bookings from anon, authenticated;
grant select on public.listing_bookings to authenticated;

-- Book (or book again after cancelling or being turned down). Returns the booking id.
create or replace function public.book_listing(p_listing_id uuid, p_note text, p_phone text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_l public.listings;
  v_id uuid;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  select * into v_l from public.listings where id = p_listing_id and community_id = public.current_community();
  if v_l.id is null or not public.is_verified() then
    raise exception 'Listing not found';
  end if;
  if v_l.seller_id = auth.uid() then
    raise exception 'You cannot book your own listing';
  end if;
  if v_l.status <> 'available' then
    raise exception 'This item is no longer available';
  end if;
  if p_phone is null or p_phone !~ '^\+?[0-9]{8,15}$' then
    raise exception 'Invalid phone';
  end if;
  if (select count(*) from public.listing_bookings
      where buyer_id = auth.uid() and created_at > now() - interval '1 day') >= 20 then
    raise exception 'Daily limit reached';
  end if;
  insert into public.listing_bookings (listing_id, buyer_id, note, buyer_phone)
  values (p_listing_id, auth.uid(), left(v_note, 300), p_phone)
  on conflict (listing_id, buyer_id) do update
    set note = excluded.note, buyer_phone = excluded.buyer_phone, status = 'pending', updated_at = now()
  returning id into v_id;
  insert into public.notifications (user_id, kind, listing_id, actor_id, community_id)
  values (v_l.seller_id, 'listing_booking', p_listing_id, auth.uid(), v_l.community_id);
  return v_id;
end;
$$;

-- The buyer cancels their booking. If the seller had accepted it, the item becomes available again.
create or replace function public.cancel_listing_booking(p_listing_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_b public.listing_bookings;
  v_l public.listings;
begin
  select * into v_b from public.listing_bookings where listing_id = p_listing_id and buyer_id = auth.uid();
  if v_b.id is null or v_b.status not in ('pending', 'accepted') then
    return;
  end if;
  select * into v_l from public.listings where id = p_listing_id;
  update public.listing_bookings set status = 'cancelled', updated_at = now() where id = v_b.id;
  if v_b.status = 'accepted' and v_l.status = 'reserved' then
    update public.listings set status = 'available' where id = p_listing_id;
  end if;
  insert into public.notifications (user_id, kind, listing_id, actor_id, community_id)
  values (v_l.seller_id, 'booking_cancelled', p_listing_id, auth.uid(), v_l.community_id);
end;
$$;

-- The seller accepts or turns down a booking. Accepting reserves the item for that buyer and turns the
-- other open requests down.
create or replace function public.answer_listing_booking(p_booking_id uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_b public.listing_bookings;
  v_l public.listings;
begin
  select * into v_b from public.listing_bookings where id = p_booking_id;
  select * into v_l from public.listings where id = v_b.listing_id;
  if v_l.id is null or v_l.seller_id <> auth.uid() then
    raise exception 'Only the seller can answer';
  end if;
  if v_l.status in ('sold', 'hidden') then
    raise exception 'This item is no longer available';
  end if;
  if v_b.status not in ('pending', 'accepted') then
    raise exception 'This booking was cancelled';
  end if;

  if p_accept then
    -- One accepted buyer at a time: everyone else still waiting is turned down.
    with others as (
      update public.listing_bookings set status = 'declined', updated_at = now()
      where listing_id = v_l.id and id <> v_b.id and status in ('pending', 'accepted')
      returning buyer_id
    )
    insert into public.notifications (user_id, kind, listing_id, actor_id, community_id)
    select buyer_id, 'booking_declined', v_l.id, auth.uid(), v_l.community_id from others;
    update public.listing_bookings set status = 'accepted', updated_at = now() where id = v_b.id;
    update public.listings set status = 'reserved' where id = v_l.id;
    insert into public.notifications (user_id, kind, listing_id, actor_id, community_id)
    values (v_b.buyer_id, 'booking_accepted', v_l.id, auth.uid(), v_l.community_id);
  else
    update public.listing_bookings set status = 'declined', updated_at = now() where id = v_b.id;
    if v_b.status = 'accepted' and v_l.status = 'reserved' then
      update public.listings set status = 'available' where id = v_l.id;
    end if;
    insert into public.notifications (user_id, kind, listing_id, actor_id, community_id)
    values (v_b.buyer_id, 'booking_declined', v_l.id, auth.uid(), v_l.community_id);
  end if;
end;
$$;

-- Booking requests on a listing, for its seller: who, where they live, their number and note.
create or replace function public.listing_bookings_list(p_listing_id uuid)
returns table (id uuid, buyer_id uuid, full_name text, building text, member_type text, buyer_phone text,
               note text, status text, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  v_l public.listings;
begin
  select * into v_l from public.listings l where l.id = p_listing_id;
  if v_l.id is null or v_l.seller_id <> auth.uid() then
    raise exception 'Only the seller can see bookings';
  end if;
  return query
    select b.id, b.buyer_id, p.full_name, m.building, m.member_type, b.buyer_phone, b.note, b.status, b.created_at
    from public.listing_bookings b
    join public.profiles p on p.id = b.buyer_id
    left join public.memberships m on m.community_id = v_l.community_id and m.user_id = b.buyer_id
    where b.listing_id = p_listing_id and b.status <> 'cancelled'
    order by (b.status = 'accepted') desc, (b.status = 'pending') desc, b.created_at;
end;
$$;

revoke execute on function public.book_listing(uuid, text, text) from anon, public;
revoke execute on function public.cancel_listing_booking(uuid) from anon, public;
revoke execute on function public.answer_listing_booking(uuid, boolean) from anon, public;
revoke execute on function public.listing_bookings_list(uuid) from anon, public;
grant execute on function public.book_listing(uuid, text, text) to authenticated;
grant execute on function public.cancel_listing_booking(uuid) to authenticated;
grant execute on function public.answer_listing_booking(uuid, boolean) to authenticated;
grant execute on function public.listing_bookings_list(uuid) to authenticated;


-- When the seller marks a reserved item available again by hand, the buyer it was kept for is told.
create or replace function public.listings_release_booking()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.status = 'reserved' and new.status = 'available' then
    with released as (
      update public.listing_bookings set status = 'declined', updated_at = now()
      where listing_id = new.id and status = 'accepted'
      returning buyer_id
    )
    insert into public.notifications (user_id, kind, listing_id, actor_id, community_id)
    select buyer_id, 'booking_declined', new.id, auth.uid(), new.community_id from released;
  end if;
  return new;
end;
$$;
revoke execute on function public.listings_release_booking() from anon, public;
create trigger listings_release_booking after update of status on public.listings
  for each row execute function public.listings_release_booking();

notify pgrst, 'reload schema';
