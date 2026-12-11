-- Organizer team for events, and a check-in mark on tickets.
--
-- The organizer (or a leader) adds up to 10 verified neighbors of the same community to an event's team.
-- Team members can do what the organizer does with bookings: see the guest list with ticket codes,
-- mark bookings paid and check people in at the door. They can't edit, cancel or delete the event,
-- and only the organizer or a leader changes the team (a member can leave it).

create table public.event_team (
  event_id uuid not null references public.events (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  added_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index event_team_user_idx on public.event_team (user_id);

alter table public.event_team enable row level security;
-- People read their own team rows (to know they're on a team); everything else goes through the functions below.
create policy event_team_select on public.event_team for select using (user_id = auth.uid());
revoke all on public.event_team from anon, authenticated;
grant select on public.event_team to authenticated;

alter table public.event_rsvps add column checked_in_at timestamptz;

-- The organizer, a team member, or a leader of the open community, for an event in the open community.
create or replace function public.is_event_staff(p_event_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.events e
    where e.id = p_event_id and e.community_id = public.current_community() and e.kind = 'event'
      and (e.author_id = auth.uid() or public.is_admin()
           or exists (select 1 from public.event_team t where t.event_id = e.id and t.user_id = auth.uid()))
  );
$$;

-- Only the organizer or a leader changes the team.
create or replace function public.can_manage_event_team(p_event_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.events e
    where e.id = p_event_id and e.community_id = public.current_community() and e.kind = 'event'
      and (e.author_id = auth.uid() or public.is_admin())
  );
$$;

-- Guest list with ticket codes: now also for team members, and with the check-in time.
drop function if exists public.event_guests(uuid);
create function public.event_guests(p_event_id uuid)
returns table (user_id uuid, full_name text, phone text, building text, member_type text, status text,
               adults int, children int, ticket_code text, paid boolean, updated_at timestamptz, checked_in_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  v_leader boolean := public.is_admin();
begin
  if not public.is_event_staff(p_event_id) then
    raise exception 'Only the organizer team can see the guest list';
  end if;
  return query
    select r.user_id, p.full_name,
           case when v_leader or r.share_phone then p.phone end,
           m.building, m.member_type, r.status, r.adults, r.children, r.ticket_code, r.paid, r.updated_at, r.checked_in_at
    from public.event_rsvps r
    join public.profiles p on p.id = r.user_id
    left join public.memberships m on m.community_id = r.community_id and m.user_id = r.user_id
    where r.event_id = p_event_id
    order by r.status, r.updated_at;
end;
$$;

create or replace function public.set_ticket_paid(p_event_id uuid, p_user_id uuid, p_paid boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_event_staff(p_event_id) then
    raise exception 'Only the organizer team can do this';
  end if;
  update public.event_rsvps set paid = p_paid, updated_at = now()
    where event_id = p_event_id and user_id = p_user_id and status = 'going';
end;
$$;

-- Mark a booking as arrived (or undo it).
create or replace function public.set_ticket_checked_in(p_event_id uuid, p_user_id uuid, p_in boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_event_staff(p_event_id) then
    raise exception 'Only the organizer team can do this';
  end if;
  update public.event_rsvps set checked_in_at = case when p_in then now() end
    where event_id = p_event_id and user_id = p_user_id and status = 'going';
end;
$$;

-- The team, for anyone on it.
create or replace function public.event_team_list(p_event_id uuid)
returns table (user_id uuid, full_name text, building text, member_type text, is_organizer boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_event_staff(p_event_id) then
    raise exception 'Only the organizer team can see the team';
  end if;
  return query
    select x.user_id, p.full_name, m.building, m.member_type, x.is_organizer
    from (
      select e.author_id as user_id, true as is_organizer, e.created_at as since from public.events e where e.id = p_event_id
      union all
      select t.user_id, false, t.created_at from public.event_team t where t.event_id = p_event_id
    ) x
    join public.profiles p on p.id = x.user_id
    left join public.memberships m on m.community_id = public.current_community() and m.user_id = x.user_id
    order by x.is_organizer desc, x.since;
end;
$$;

-- Neighbors the organizer can add: verified members of the open community whose name matches.
create or replace function public.event_team_candidates(p_event_id uuid, p_query text)
returns table (user_id uuid, full_name text, building text, member_type text)
language plpgsql stable security definer set search_path = public as $$
declare
  v_q text := btrim(coalesce(p_query, ''));
begin
  if not public.can_manage_event_team(p_event_id) then
    raise exception 'Only the organizer can add team members';
  end if;
  if char_length(v_q) < 2 then
    return;
  end if;
  return query
    select m.user_id, p.full_name, m.building, m.member_type
    from public.memberships m
    join public.profiles p on p.id = m.user_id
    where m.community_id = public.current_community() and m.status = 'verified'
      and p.full_name ilike '%' || replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_') || '%'
      and m.user_id <> (select author_id from public.events where id = p_event_id)
      and not exists (select 1 from public.event_team t where t.event_id = p_event_id and t.user_id = m.user_id)
    order by p.full_name
    limit 8;
end;
$$;

create or replace function public.event_team_add(p_event_id uuid, p_user_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.can_manage_event_team(p_event_id) then
    raise exception 'Only the organizer can add team members';
  end if;
  if not exists (select 1 from public.memberships where community_id = public.current_community()
                 and user_id = p_user_id and status = 'verified') then
    raise exception 'Only verified members of this community can join the team';
  end if;
  if p_user_id = (select author_id from public.events where id = p_event_id) then
    raise exception 'The organizer is already on the team';
  end if;
  if (select count(*) from public.event_team where event_id = p_event_id) >= 10 then
    raise exception 'A team can have up to 10 people';
  end if;
  insert into public.event_team (event_id, user_id, added_by) values (p_event_id, p_user_id, auth.uid())
    on conflict do nothing;
end;
$$;

-- The organizer or a leader removes someone; anyone on the team can leave it.
create or replace function public.event_team_remove(p_event_id uuid, p_user_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not (public.can_manage_event_team(p_event_id) or (p_user_id = auth.uid() and public.is_event_staff(p_event_id))) then
    raise exception 'Only the organizer can remove team members';
  end if;
  delete from public.event_team where event_id = p_event_id and user_id = p_user_id;
end;
$$;

revoke execute on function public.is_event_staff(uuid) from anon, public;
revoke execute on function public.can_manage_event_team(uuid) from anon, public;
revoke execute on function public.event_guests(uuid) from anon, public;
revoke execute on function public.set_ticket_paid(uuid, uuid, boolean) from anon, public;
revoke execute on function public.set_ticket_checked_in(uuid, uuid, boolean) from anon, public;
revoke execute on function public.event_team_list(uuid) from anon, public;
revoke execute on function public.event_team_candidates(uuid, text) from anon, public;
revoke execute on function public.event_team_add(uuid, uuid) from anon, public;
revoke execute on function public.event_team_remove(uuid, uuid) from anon, public;
grant execute on function public.is_event_staff(uuid) to authenticated;
grant execute on function public.can_manage_event_team(uuid) to authenticated;
grant execute on function public.event_guests(uuid) to authenticated;
grant execute on function public.set_ticket_paid(uuid, uuid, boolean) to authenticated;
grant execute on function public.set_ticket_checked_in(uuid, uuid, boolean) to authenticated;
grant execute on function public.event_team_list(uuid) to authenticated;
grant execute on function public.event_team_candidates(uuid, text) to authenticated;
grant execute on function public.event_team_add(uuid, uuid) to authenticated;
grant execute on function public.event_team_remove(uuid, uuid) to authenticated;

notify pgrst, 'reload schema';
