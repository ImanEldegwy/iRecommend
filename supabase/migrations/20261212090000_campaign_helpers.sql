-- "I'll help" for campaigns, with a short note, and organizer teams for campaigns too.
--
-- A member taps "I'll help" on a campaign and can add a note ("I'll sponsor 2 trees").
-- It is stored as a 'going' answer of one person in event_rsvps, so counts and the guest list work as for events.
-- The organizer, their team and leaders see helpers with their notes (phone only if the helper shares it).

alter table public.event_rsvps add column note text check (note is null or char_length(note) <= 200);

create or replace function public.help_campaign(p_event_id uuid, p_help boolean, p_note text default null, p_share_phone boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_event public.events;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if not public.is_verified() then
    raise exception 'Only verified members can help';
  end if;
  select * into v_event from public.events
    where id = p_event_id and community_id = public.current_community();
  if not found or v_event.kind <> 'campaign' then
    raise exception 'Campaign not found';
  end if;
  if not coalesce(p_help, false) then
    delete from public.event_rsvps where event_id = p_event_id and user_id = auth.uid();
    return;
  end if;
  if v_event.status <> 'visible' then
    raise exception 'This campaign is not open';
  end if;
  if v_event.ends_at is not null and v_event.ends_at < now() then
    raise exception 'This campaign is over';
  end if;
  if char_length(v_note) > 200 then
    raise exception 'The note is too long';
  end if;
  insert into public.event_rsvps (event_id, user_id, community_id, status, adults, children, note, share_phone)
    values (p_event_id, auth.uid(), v_event.community_id, 'going', 1, 0, v_note, coalesce(p_share_phone, false))
  on conflict (event_id, user_id) do update
    set status = 'going', adults = 1, children = 0, note = excluded.note, share_phone = excluded.share_phone, updated_at = now();
end;
$$;

-- Teams now work for campaigns as well as events.
create or replace function public.is_event_staff(p_event_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.events e
    where e.id = p_event_id and e.community_id = public.current_community()
      and (e.author_id = auth.uid() or public.is_admin()
           or exists (select 1 from public.event_team t where t.event_id = e.id and t.user_id = auth.uid()))
  );
$$;

create or replace function public.can_manage_event_team(p_event_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.events e
    where e.id = p_event_id and e.community_id = public.current_community()
      and (e.author_id = auth.uid() or public.is_admin())
  );
$$;

-- The guest (or helper) list now carries the note.
drop function if exists public.event_guests(uuid);
create function public.event_guests(p_event_id uuid)
returns table (user_id uuid, full_name text, phone text, building text, member_type text, status text,
               adults int, children int, ticket_code text, paid boolean, updated_at timestamptz, checked_in_at timestamptz, note text)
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
           m.building, m.member_type, r.status, r.adults, r.children, r.ticket_code, r.paid, r.updated_at, r.checked_in_at, r.note
    from public.event_rsvps r
    join public.profiles p on p.id = r.user_id
    left join public.memberships m on m.community_id = r.community_id and m.user_id = r.user_id
    where r.event_id = p_event_id
    order by r.status, r.updated_at;
end;
$$;

revoke execute on function public.help_campaign(uuid, boolean, text, boolean) from anon, public;
revoke execute on function public.event_guests(uuid) from anon, public;
grant execute on function public.help_campaign(uuid, boolean, text, boolean) to authenticated;
grant execute on function public.event_guests(uuid) to authenticated;

notify pgrst, 'reload schema';
