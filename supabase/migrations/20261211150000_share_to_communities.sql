-- Share to my other communities (Iman, 2026-12-10): a member of several communities can post the same
-- review, item for sale or event in their other communities too. Each copy is a normal post of that
-- community: it follows its rules (reviews and members' events wait for its leaders), and deleting one
-- copy leaves the others. Photos are copied to new files by the app first, so each copy owns its own.
-- Apply live after the code is merged and deployed.

-- Am I a verified member of this (active) community?
create or replace function public.is_member_of(p_community uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.memberships m join public.communities c on c.id = m.community_id
    where m.community_id = p_community and m.user_id = auth.uid() and m.status = 'verified' and c.status = 'active'
  );
$$;
revoke execute on function public.is_member_of(uuid) from public, anon;
grant execute on function public.is_member_of(uuid) to authenticated;

-- A new event is live at once only when its author leads the community it is posted in
-- (before, this looked at the open community, which is the same for every normal post).
create or replace function public.event_starts_pending()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.status := case
    when exists (select 1 from public.memberships
                 where community_id = new.community_id and user_id = auth.uid() and role = 'leader' and status = 'verified')
    then 'visible' else 'pending' end;
  new.decision_note := null;
  new.decided_by := null;
  new.decided_at := null;
  return new;
end;
$$;
revoke execute on function public.event_starts_pending() from public, anon, authenticated;

-- Photos handed to a copy must be this member's own files, and not used by another post already.
create or replace function public.own_new_paths(p_paths text[])
returns boolean language sql stable security definer set search_path = public as $$
  select not exists (
    select 1 from unnest(coalesce(p_paths, '{}')) p
    where p not like auth.uid()::text || '/%' or p like '%..%'
       or exists (select 1 from public.listings l where p = any (l.photo_paths))
       or exists (select 1 from public.events e where e.photo_path = p)
       or exists (select 1 from public.review_photos rp where rp.path = p)
  );
$$;
revoke execute on function public.own_new_paths(text[]) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Item for sale
-- ---------------------------------------------------------------------------
create or replace function public.share_listing(p_listing uuid, p_community uuid, p_photo_paths text[])
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v public.listings;
  v_id uuid;
begin
  select * into v from public.listings where id = p_listing and seller_id = auth.uid();
  if not found then raise exception 'Listing not found'; end if;
  if p_community = v.community_id or not public.is_member_of(p_community) then
    raise exception 'Not a member of that community';
  end if;
  if coalesce(array_length(p_photo_paths, 1), 0) > 5 or not public.own_new_paths(p_photo_paths) then
    raise exception 'Photos not allowed';
  end if;
  insert into public.listings (community_id, seller_id, title, description, price_egp, condition, contact_phone, photo_paths)
    values (p_community, auth.uid(), v.title, v.description, v.price_egp, v.condition, v.contact_phone, coalesce(p_photo_paths, '{}'))
    returning id into v_id;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Event or campaign (waits for that community's leaders unless I lead it)
-- ---------------------------------------------------------------------------
create or replace function public.share_event(p_event uuid, p_community uuid, p_photo_path text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v public.events;
  v_id uuid;
begin
  select * into v from public.events where id = p_event and author_id = auth.uid();
  if not found then raise exception 'Event not found'; end if;
  if p_community = v.community_id or not public.is_member_of(p_community) then
    raise exception 'Not a member of that community';
  end if;
  if p_photo_path is not null and not public.own_new_paths(array[p_photo_path]) then
    raise exception 'Photos not allowed';
  end if;
  insert into public.events (community_id, author_id, kind, title, description, location, starts_at, ends_at,
                             how_to_help, contact_phone, link_url, photo_path, children_allowed,
                             requires_ticket, ticket_price_egp, capacity, ticket_info)
    values (p_community, auth.uid(), v.kind, v.title, v.description, v.location, v.starts_at, v.ends_at,
            v.how_to_help, v.contact_phone, v.link_url, p_photo_path, v.children_allowed,
            v.requires_ticket, v.ticket_price_egp, v.capacity, v.ticket_info)
    returning id into v_id;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Review: goes on the same provider (same phone) in the other community, which is created there if it
-- isn't listed yet. Waits for that community's leaders like any review. Skipped (returns null) when the
-- provider is hidden there after a provider request.
-- ---------------------------------------------------------------------------
create or replace function public.share_review(p_review uuid, p_community uuid, p_photo_paths text[], p_photo_hashes text[])
returns uuid language plpgsql security definer set search_path = public as $$
declare
  r public.reviews;
  w public.workers;
  v_worker uuid;
  v_hidden timestamptz;
  v_review uuid;
  v_n int := coalesce(array_length(p_photo_paths, 1), 0);
begin
  select * into r from public.reviews where id = p_review and author_id = auth.uid();
  if not found then raise exception 'Review not found'; end if;
  if p_community = r.community_id or not public.is_member_of(p_community) then
    raise exception 'Not a member of that community';
  end if;
  if v_n > 6 or v_n <> coalesce(array_length(p_photo_hashes, 1), 0) or not public.own_new_paths(p_photo_paths)
     or exists (select 1 from unnest(coalesce(p_photo_hashes, '{}')) h where h !~ '^[0-9a-f]{64}$') then
    raise exception 'Photos not allowed';
  end if;
  select * into w from public.workers where id = r.worker_id;

  select id, hidden_at into v_worker, v_hidden from public.workers
    where community_id = p_community and merged_into is null and phone = w.phone
    limit 1;
  if v_hidden is not null then
    return null;
  end if;
  if v_worker is null then
    insert into public.workers (name, phone, community_id, created_by)
      values (w.name, w.phone, p_community, auth.uid())
      returning id into v_worker;
    insert into public.worker_trades (worker_id, trade_id)
      select v_worker, wt.trade_id from public.worker_trades wt where wt.worker_id = w.id
      on conflict do nothing;
  end if;
  insert into public.worker_trades (worker_id, trade_id) values (v_worker, r.trade_id) on conflict do nothing;

  insert into public.reviews (worker_id, author_id, community_id, trade_id, job_date, rating_overall, rating_quality,
                              rating_price, rating_punctuality, rating_cleanliness, price_level, amount_egp, description,
                              would_hire_again, status)
    values (v_worker, auth.uid(), p_community, r.trade_id, r.job_date, r.rating_overall, r.rating_quality,
            r.rating_price, r.rating_punctuality, r.rating_cleanliness, r.price_level, r.amount_egp, r.description,
            r.would_hire_again, 'pending')
    returning id into v_review;
  insert into public.review_photos (review_id, path, sha256)
    select v_review, p, h from unnest(p_photo_paths, p_photo_hashes) as u(p, h);
  return v_worker;
end;
$$;

revoke execute on function public.share_listing(uuid, uuid, text[]) from public, anon;
revoke execute on function public.share_event(uuid, uuid, text) from public, anon;
revoke execute on function public.share_review(uuid, uuid, text[], text[]) from public, anon;
grant execute on function public.share_listing(uuid, uuid, text[]) to authenticated;
grant execute on function public.share_event(uuid, uuid, text) to authenticated;
grant execute on function public.share_review(uuid, uuid, text[], text[]) to authenticated;

notify pgrst, 'reload schema';
