-- Invite neighbors to an event or campaign.
--
-- The organizer, their team or a leader picks verified neighbors of the community; each gets an in-app
-- notification ("Mona invited you to ...") and sees an invitation note on the post. The organizer sees who was
-- invited and whether they answered.

-- Notifications can now point at an event instead of a question.
alter table public.notifications alter column question_id drop not null;
alter table public.notifications add column event_id uuid references public.events (id) on delete cascade;
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('new_question', 'new_answer', 'event_invite'));
alter table public.notifications add constraint notifications_target_check
  check (question_id is not null or event_id is not null);

create table public.event_invites (
  event_id uuid not null references public.events (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  invited_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index event_invites_user_idx on public.event_invites (user_id);

alter table public.event_invites enable row level security;
-- People read their own invitations; everything else goes through the functions below.
create policy event_invites_select on public.event_invites for select using (user_id = auth.uid());
revoke all on public.event_invites from anon, authenticated;
grant select on public.event_invites to authenticated;

-- Neighbors the organizer team can invite: verified members whose name matches, not yet invited or answered.
create or replace function public.invite_candidates(p_event_id uuid, p_query text)
returns table (user_id uuid, full_name text, building text, member_type text)
language plpgsql stable security definer set search_path = public as $$
declare
  v_q text := btrim(coalesce(p_query, ''));
begin
  if not public.is_event_staff(p_event_id) then
    raise exception 'Only the organizer team can invite';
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
      and not exists (select 1 from public.event_invites i where i.event_id = p_event_id and i.user_id = m.user_id)
      and not exists (select 1 from public.event_rsvps r where r.event_id = p_event_id and r.user_id = m.user_id)
    order by p.full_name
    limit 8;
end;
$$;

-- Invite one or more neighbors; returns how many new invitations were sent.
create or replace function public.invite_to_event(p_event_id uuid, p_user_ids uuid[])
returns int language plpgsql security definer set search_path = public as $$
declare
  v_event public.events;
  v_count int;
begin
  if not public.is_event_staff(p_event_id) then
    raise exception 'Only the organizer team can invite';
  end if;
  select * into v_event from public.events where id = p_event_id;
  if v_event.status <> 'visible' then
    raise exception 'Only live posts can be shared';
  end if;
  if coalesce(array_length(p_user_ids, 1), 0) > 50 then
    raise exception 'Invite up to 50 people at a time';
  end if;
  if (select count(*) from public.event_invites where event_id = p_event_id) + coalesce(array_length(p_user_ids, 1), 0) > 500 then
    raise exception 'Too many invitations for one post';
  end if;
  with picked as (
    select distinct m.user_id
    from unnest(p_user_ids) u(id)
    join public.memberships m on m.user_id = u.id and m.community_id = v_event.community_id and m.status = 'verified'
    where m.user_id <> v_event.author_id and m.user_id <> auth.uid()
  ), added as (
    insert into public.event_invites (event_id, user_id, invited_by)
    select p_event_id, user_id, auth.uid() from picked
    on conflict do nothing
    returning user_id
  ), told as (
    insert into public.notifications (user_id, kind, event_id, actor_id, community_id)
    select user_id, 'event_invite', p_event_id, auth.uid(), v_event.community_id from added
    returning 1
  )
  select count(*) into v_count from told;
  return v_count;
end;
$$;

-- Who was invited, by whom, and whether they answered.
create or replace function public.event_invites_list(p_event_id uuid)
returns table (user_id uuid, full_name text, building text, member_type text, invited_by_name text, answer text, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_event_staff(p_event_id) then
    raise exception 'Only the organizer team can see invitations';
  end if;
  return query
    select i.user_id, p.full_name, m.building, m.member_type, ib.full_name,
           coalesce(r.status, 'none'), i.created_at
    from public.event_invites i
    join public.profiles p on p.id = i.user_id
    left join public.profiles ib on ib.id = i.invited_by
    left join public.memberships m on m.community_id = public.current_community() and m.user_id = i.user_id
    left join public.event_rsvps r on r.event_id = i.event_id and r.user_id = i.user_id
    where i.event_id = p_event_id
    order by i.created_at desc;
end;
$$;

revoke execute on function public.invite_candidates(uuid, text) from anon, public;
revoke execute on function public.invite_to_event(uuid, uuid[]) from anon, public;
revoke execute on function public.event_invites_list(uuid) from anon, public;
grant execute on function public.invite_candidates(uuid, text) to authenticated;
grant execute on function public.invite_to_event(uuid, uuid[]) to authenticated;
grant execute on function public.event_invites_list(uuid) to authenticated;

notify pgrst, 'reload schema';
