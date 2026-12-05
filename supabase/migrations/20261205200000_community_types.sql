-- Community types: a compound, a neighborhood or a school. Each asks new members different things.
--   compound:     building + unit, owner or tenant (one unit, limited accounts, as before)
--   neighborhood: street + building/house number, resident or local business
--   school:       parent (child's name, grade, class), teacher (grade or subject) or staff (department)
-- memberships.building holds the first answer (building, street, grade, subject or department) and
-- memberships.unit_number the second (unit, house number or class), which schools may leave empty.

alter table public.communities
  add column kind text not null default 'compound' check (kind in ('compound', 'neighborhood', 'school'));
grant update (kind) on public.communities to authenticated;

alter table public.memberships
  add column member_type text check (member_type in ('owner', 'tenant', 'resident', 'business', 'parent', 'teacher', 'staff')),
  add column child_name text check (child_name is null or char_length(child_name) between 1 and 80);
-- Neighbors may see whether someone is a parent, teacher, tenant...; the child's name stays with leaders.
grant select (member_type) on public.memberships to authenticated;
alter table public.memberships alter column unit_number drop not null;
alter table public.memberships drop constraint memberships_unit_number_check;
alter table public.memberships add constraint memberships_unit_number_check
  check (unit_number is null or char_length(unit_number) between 1 and 20);

-- Which member types fit which community.
create or replace function public.member_type_fits(p_kind text, p_type text)
returns boolean language sql immutable as $$
  select p_type is null
      or (p_kind = 'compound' and p_type in ('owner', 'tenant'))
      or (p_kind = 'neighborhood' and p_type in ('resident', 'business'))
      or (p_kind = 'school' and p_type in ('parent', 'teacher', 'staff'));
$$;

-- Ask for a new community of a given kind. It waits for a platform admin; the person asking becomes its leader.
drop function public.create_community(text, text, text, text, text);
create function public.create_community(
  p_name text, p_city text, p_description text, p_building text, p_unit_number text,
  p_kind text default 'compound', p_member_type text default null, p_child_name text default null
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
begin
  if not exists (select 1 from public.profiles where id = auth.uid()) then
    raise exception 'Finish your profile first';
  end if;
  if not public.member_type_fits(p_kind, p_member_type) then
    raise exception 'This member type does not fit this kind of community';
  end if;
  if (select count(*) from public.communities where created_by = auth.uid() and status = 'pending') >= 3 then
    raise exception 'You already have communities waiting for approval';
  end if;
  insert into public.communities (name, city, description, created_by, kind)
    values (trim(p_name), nullif(trim(p_city), ''), nullif(trim(p_description), ''), auth.uid(), p_kind)
    returning id into v_id;
  insert into public.memberships (community_id, user_id, role, status, building, unit_number, member_type, child_name)
    values (v_id, auth.uid(), 'leader', 'verified', trim(p_building), nullif(trim(p_unit_number), ''),
            p_member_type, nullif(trim(p_child_name), ''));
  return v_id;
end;
$$;

-- Ask to join with an invite code. A leader approves the request.
drop function public.join_community(text, text, text, text);
create function public.join_community(
  p_code text, p_building text, p_unit_number text, p_proof_path text default null,
  p_member_type text default null, p_child_name text default null
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_kind text;
  v_status text;
begin
  if not exists (select 1 from public.profiles where id = auth.uid()) then
    raise exception 'Finish your profile first';
  end if;
  select id, kind into v_id, v_kind from public.communities where invite_code = lower(trim(p_code)) and status = 'active';
  if v_id is null then
    raise exception 'Invite code not found';
  end if;
  if not public.member_type_fits(v_kind, p_member_type) then
    raise exception 'This member type does not fit this kind of community';
  end if;
  if v_kind = 'compound' and nullif(trim(p_unit_number), '') is null then
    raise exception 'Unit number is required';
  end if;
  select status into v_status from public.memberships where community_id = v_id and user_id = auth.uid();
  if v_status is null then
    insert into public.memberships (community_id, user_id, building, unit_number, proof_path, member_type, child_name)
      values (v_id, auth.uid(), trim(p_building), nullif(trim(p_unit_number), ''), p_proof_path,
              p_member_type, nullif(trim(p_child_name), ''));
  elsif v_status = 'rejected' then
    update public.memberships
      set status = 'pending', building = trim(p_building), unit_number = nullif(trim(p_unit_number), ''),
          member_type = p_member_type, child_name = nullif(trim(p_child_name), ''),
          proof_path = coalesce(p_proof_path, proof_path), note = null, decided_by = null, decided_at = null,
          created_at = now()
      where community_id = v_id and user_id = auth.uid();
  end if;
  return v_id;
end;
$$;

-- The join page needs the kind to show the right form.
drop function public.community_by_invite(text);
create function public.community_by_invite(p_code text)
returns table (id uuid, name text, city text, status text, kind text)
language sql stable security definer set search_path = public as $$
  select id, name, city, status, kind from public.communities where invite_code = lower(trim(p_code)) and status = 'active';
$$;

-- Approving: compounds still check how many accounts a unit has; neighborhoods and schools don't use units.
create or replace function public.decide_owner(p_profile_id uuid, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_cid uuid := public.current_community();
  v_kind text := (select kind from public.communities where id = public.current_community());
  v_member public.memberships;
  v_unit public.units;
  v_count int;
begin
  if not public.is_admin() then
    raise exception 'Only leaders can approve members';
  end if;

  select * into v_member from public.memberships
    where community_id = v_cid and user_id = p_profile_id and status = 'pending' for update;
  if not found then
    raise exception 'No request waiting from this person';
  end if;

  if p_approve then
    if v_kind = 'compound' and v_member.unit_number is not null then
      insert into public.units (community_id, building, unit_number)
        values (v_cid, v_member.building, v_member.unit_number)
        on conflict (community_id, building, unit_number) do nothing;
      select * into v_unit from public.units
        where community_id = v_cid and building = v_member.building and unit_number = v_member.unit_number;

      select count(*) into v_count from public.memberships
        where community_id = v_cid and unit_id = v_unit.id and status = 'verified' and user_id <> p_profile_id;
      if v_count >= v_unit.max_accounts then
        raise exception 'This unit already has % verified accounts', v_unit.max_accounts;
      end if;
    end if;

    update public.memberships set status = 'verified', unit_id = v_unit.id, note = nullif(trim(p_note), ''),
                                  decided_by = auth.uid(), decided_at = now()
      where community_id = v_cid and user_id = p_profile_id;
    -- Open it for them if they have nothing open yet.
    update public.profiles set current_community_id = v_cid
      where id = p_profile_id and (current_community_id is null or not exists (
        select 1 from public.memberships m where m.community_id = profiles.current_community_id
          and m.user_id = profiles.id and m.status = 'verified'));
  else
    update public.memberships set status = 'rejected', note = nullif(trim(p_note), ''),
                                  decided_by = auth.uid(), decided_at = now()
      where community_id = v_cid and user_id = p_profile_id;
  end if;

  insert into public.audit_log (actor_id, action, target_table, target_id, community_id, details)
    values (auth.uid(), case when p_approve then 'approve_owner' else 'reject_owner' end,
            'memberships', p_profile_id::text, v_cid, jsonb_build_object('note', p_note));
end;
$$;

-- Leaders see the member type and child's name of people waiting to join.
drop function public.list_pending_owners();
create function public.list_pending_owners()
returns table (
  id uuid, full_name text, phone text, building text, unit_number text, email text,
  proof_path text, requested_at timestamptz, unit_verified_count int, member_type text, child_name text
) language plpgsql stable security definer set search_path = public as $$
declare
  v_cid uuid := public.current_community();
begin
  if not public.is_admin() then
    raise exception 'Only leaders can see people waiting to join';
  end if;
  return query
    select p.id, p.full_name, p.phone, m.building, m.unit_number, u.email::text, m.proof_path, m.created_at,
           (select count(*)::int from public.memberships m2
              where m2.community_id = v_cid and m2.building = m.building and m2.unit_number = m.unit_number
                and m2.status = 'verified'),
           m.member_type, m.child_name
    from public.memberships m
    join public.profiles p on p.id = m.user_id
    join auth.users u on u.id = m.user_id
    where m.community_id = v_cid and m.status = 'pending'
    order by m.created_at;
end;
$$;

drop function public.list_pending_communities();
create function public.list_pending_communities()
returns table (id uuid, name text, city text, description text, created_at timestamptz,
               requester_name text, requester_phone text, requester_email text, building text, unit_number text,
               kind text, member_type text, child_name text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Only platform admins can see communities waiting for approval';
  end if;
  return query
    select c.id, c.name, c.city, c.description, c.created_at,
           p.full_name, p.phone, u.email::text, m.building, m.unit_number, c.kind, m.member_type, m.child_name
    from public.communities c
    left join public.profiles p on p.id = c.created_by
    left join auth.users u on u.id = c.created_by
    left join public.memberships m on m.community_id = c.id and m.user_id = c.created_by
    where c.status = 'pending'
    order by c.created_at;
end;
$$;

drop function public.my_communities();
create function public.my_communities()
returns table (id uuid, name text, city text, community_status text, role text, status text,
               building text, unit_number text, note text, is_current boolean,
               kind text, member_type text, child_name text)
language sql stable security definer set search_path = public as $$
  select c.id, c.name, c.city, c.status, m.role, m.status, m.building, m.unit_number,
         coalesce(m.note, c.decision_note), c.id = public.current_community(), c.kind, m.member_type, m.child_name
  from public.memberships m
  join public.communities c on c.id = m.community_id
  where m.user_id = auth.uid()
  order by (c.id = public.current_community()) desc nulls last, m.created_at;
$$;

drop function public.open_community();
create function public.open_community()
returns table (id uuid, name text, role text, building text, unit_number text, status text, theme text,
               kind text, member_type text, child_name text)
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid := public.current_community();
begin
  if v_id is null then
    select m.community_id into v_id
    from public.memberships m join public.communities c on c.id = m.community_id
    where m.user_id = auth.uid() and m.status = 'verified' and c.status = 'active'
    order by m.created_at limit 1;
    if v_id is not null then
      update public.profiles set current_community_id = v_id where profiles.id = auth.uid();
    end if;
  end if;
  return query
    select c.id, c.name, m.role, m.building, m.unit_number, m.status, c.theme, c.kind, m.member_type, m.child_name
    from public.communities c join public.memberships m on m.community_id = c.id and m.user_id = auth.uid()
    where c.id = v_id;
end;
$$;

revoke execute on function public.create_community(text, text, text, text, text, text, text, text) from anon, public;
revoke execute on function public.join_community(text, text, text, text, text, text) from anon, public;
revoke execute on function public.community_by_invite(text) from anon, public;
revoke execute on function public.list_pending_owners() from anon, public;
revoke execute on function public.list_pending_communities() from anon, public;
revoke execute on function public.my_communities() from anon, public;
revoke execute on function public.open_community() from anon, public;
grant execute on function public.create_community(text, text, text, text, text, text, text, text) to authenticated;
grant execute on function public.join_community(text, text, text, text, text, text) to authenticated;
grant execute on function public.community_by_invite(text) to authenticated;
grant execute on function public.list_pending_owners() to authenticated;
grant execute on function public.list_pending_communities() to authenticated;
grant execute on function public.my_communities() to authenticated;
grant execute on function public.open_community() to authenticated;

notify pgrst, 'reload schema';
