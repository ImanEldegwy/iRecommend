-- Events: who is coming. Members answer "going" or "can't make it", say how many adults and children,
-- and book tickets when the event needs them. Organizers set whether children are welcome, a ticket price,
-- how many places there are, and how to pay. No online payment: the organizer collects it.

alter table public.events
  add column children_allowed boolean not null default true,
  add column requires_ticket boolean not null default false,
  add column ticket_price_egp int check (ticket_price_egp is null or ticket_price_egp between 0 and 1000000),
  add column capacity int check (capacity is null or capacity between 1 and 100000),
  add column ticket_info text check (ticket_info is null or char_length(ticket_info) <= 500);
grant update (children_allowed, requires_ticket, ticket_price_egp, capacity, ticket_info) on public.events to authenticated;

create table public.event_rsvps (
  event_id uuid not null references public.events (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  community_id uuid not null references public.communities (id) on delete cascade,
  status text not null check (status in ('going', 'not_going')),
  adults int not null default 1 check (adults between 0 and 20),
  children int not null default 0 check (children between 0 and 20),
  ticket_code text,
  paid boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (event_id, user_id),
  check (status <> 'going' or adults + children >= 1)
);
create index event_rsvps_event_idx on public.event_rsvps (event_id, status);

alter table public.event_rsvps enable row level security;
-- Members read their own answers; counts and guest lists come from the functions below.
create policy event_rsvps_select on public.event_rsvps for select using (user_id = auth.uid());
revoke all on public.event_rsvps from anon, authenticated;
grant select on public.event_rsvps to authenticated;

-- Answer (or change the answer) for an event in the open community. p_status 'none' takes the answer back.
create or replace function public.rsvp_event(p_event_id uuid, p_status text, p_adults int default 1, p_children int default 0)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_event public.events;
  v_taken int;
  v_code text;
begin
  if not public.is_verified() then
    raise exception 'Only verified members can answer';
  end if;
  select * into v_event from public.events
    where id = p_event_id and community_id = public.current_community() for update;
  if not found or v_event.kind <> 'event' then
    raise exception 'Event not found';
  end if;
  if p_status = 'none' then
    delete from public.event_rsvps where event_id = p_event_id and user_id = auth.uid();
    return null;
  end if;
  if p_status not in ('going', 'not_going') then
    raise exception 'Unknown answer';
  end if;
  if v_event.status <> 'visible' then
    raise exception 'This event is not open for answers';
  end if;
  if coalesce(v_event.ends_at, v_event.starts_at) < now() then
    raise exception 'This event is over';
  end if;
  if p_status = 'going' then
    if coalesce(p_children, 0) > 0 and not v_event.children_allowed then
      raise exception 'Children are not allowed at this event';
    end if;
    if coalesce(p_adults, 0) + coalesce(p_children, 0) < 1 then
      raise exception 'Say how many are coming';
    end if;
    if v_event.capacity is not null then
      select coalesce(sum(adults + children), 0) into v_taken from public.event_rsvps
        where event_id = p_event_id and status = 'going' and user_id <> auth.uid();
      if v_taken + p_adults + p_children > v_event.capacity then
        raise exception 'Not enough places left';
      end if;
    end if;
    -- A short booking code for ticketed events, kept when the booking changes.
    if v_event.requires_ticket then
      v_code := coalesce((select ticket_code from public.event_rsvps where event_id = p_event_id and user_id = auth.uid()),
                         upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6)));
    end if;
  end if;
  insert into public.event_rsvps (event_id, user_id, community_id, status, adults, children, ticket_code)
    values (p_event_id, auth.uid(), v_event.community_id, p_status,
            case when p_status = 'going' then p_adults else 0 end,
            case when p_status = 'going' then p_children else 0 end, v_code)
  on conflict (event_id, user_id) do update
    set status = excluded.status, adults = excluded.adults, children = excluded.children,
        ticket_code = excluded.ticket_code, paid = case when excluded.status = 'going' then event_rsvps.paid else false end,
        updated_at = now();
  return v_code;
end;
$$;

-- Head counts for events in the open community: people going, households going, households not going.
create or replace function public.event_counts(p_event_ids uuid[])
returns table (event_id uuid, people int, households int, not_going int)
language sql stable security definer set search_path = public as $$
  select r.event_id,
         coalesce(sum(r.adults + r.children) filter (where r.status = 'going'), 0)::int,
         (count(*) filter (where r.status = 'going'))::int,
         (count(*) filter (where r.status = 'not_going'))::int
  from public.event_rsvps r
  join public.events e on e.id = r.event_id
  where r.event_id = any(p_event_ids) and e.community_id = public.current_community() and public.is_verified()
  group by r.event_id;
$$;

-- The guest list, for the organizer and the community's leaders only.
create or replace function public.event_guests(p_event_id uuid)
returns table (user_id uuid, full_name text, phone text, building text, member_type text, status text,
               adults int, children int, ticket_code text, paid boolean, updated_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from public.events e where e.id = p_event_id and e.community_id = public.current_community()
                 and (e.author_id = auth.uid() or public.is_admin())) then
    raise exception 'Only the organizer can see the guest list';
  end if;
  return query
    select r.user_id, p.full_name, p.phone, m.building, m.member_type, r.status, r.adults, r.children,
           r.ticket_code, r.paid, r.updated_at
    from public.event_rsvps r
    join public.profiles p on p.id = r.user_id
    left join public.memberships m on m.community_id = r.community_id and m.user_id = r.user_id
    where r.event_id = p_event_id
    order by r.status, r.updated_at;
end;
$$;

-- The organizer marks a booking as paid (or not).
create or replace function public.set_ticket_paid(p_event_id uuid, p_user_id uuid, p_paid boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.events e where e.id = p_event_id and e.community_id = public.current_community()
                 and (e.author_id = auth.uid() or public.is_admin())) then
    raise exception 'Only the organizer can do this';
  end if;
  update public.event_rsvps set paid = p_paid, updated_at = now()
    where event_id = p_event_id and user_id = p_user_id and status = 'going';
end;
$$;

revoke execute on function public.rsvp_event(uuid, text, int, int) from anon, public;
revoke execute on function public.event_counts(uuid[]) from anon, public;
revoke execute on function public.event_guests(uuid) from anon, public;
revoke execute on function public.set_ticket_paid(uuid, uuid, boolean) from anon, public;
grant execute on function public.rsvp_event(uuid, text, int, int) to authenticated;
grant execute on function public.event_counts(uuid[]) to authenticated;
grant execute on function public.event_guests(uuid) to authenticated;
grant execute on function public.set_ticket_paid(uuid, uuid, boolean) to authenticated;

notify pgrst, 'reload schema';
