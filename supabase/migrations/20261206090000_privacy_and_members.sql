-- Privacy and member management, needed before launch (security review items H2, H3, H5).
--
--   * Consent: everyone accepts the privacy policy and terms once (profiles.consented_at).
--     New people accept when they sign up; people who signed up before are asked on their next visit.
--   * Guardian consent: a parent joining a school with a child's name must confirm it (memberships.guardian_consent_at).
--   * Leaders can suspend, reinstate or remove a member; members can leave a community. Former and
--     suspended members lose access at once, because current_community() only opens verified memberships.
--     Someone who left or was removed can ask to join again; a suspended person cannot until reinstated.
--   * Anyone can delete their account: their profile, memberships, posts, reviews, RSVPs and
--     notifications go with it. The app removes their uploaded files first, through the Storage API.

-- ---------------------------------------------------------------------------
-- Consent
-- ---------------------------------------------------------------------------

alter table public.profiles
  add column consented_at timestamptz,
  add column consent_version text check (consent_version is null or char_length(consent_version) <= 20);

-- New profiles must carry consent; the person can only set it to "now".
create or replace function public.guard_profile_consent()
returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' and (new.consented_at is null or new.consent_version is null) then
    raise exception 'Please accept the privacy policy and terms first';
  end if;
  if new.consented_at is not null and (tg_op = 'INSERT' or new.consented_at is distinct from old.consented_at) then
    new.consented_at := now();
  end if;
  return new;
end;
$$;
create trigger profiles_consent before insert or update of consented_at on public.profiles
  for each row execute function public.guard_profile_consent();

-- People who signed up before consent existed accept here.
create or replace function public.accept_terms(p_version text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_version is null or char_length(p_version) > 20 then
    raise exception 'Unknown version';
  end if;
  update public.profiles set consented_at = now(), consent_version = p_version where id = auth.uid();
  if not found then
    raise exception 'Finish your profile first';
  end if;
end;
$$;
revoke execute on function public.accept_terms(text) from anon;

-- ---------------------------------------------------------------------------
-- Guardian consent for a child's name (schools)
-- ---------------------------------------------------------------------------

alter table public.memberships add column guardian_consent_at timestamptz;
-- Leaders see it next to the child's name.
grant select (guardian_consent_at) on public.memberships to authenticated;

drop function public.create_community(text, text, text, text, text, text, text, text);
create function public.create_community(
  p_name text, p_city text, p_description text, p_building text, p_unit_number text,
  p_kind text default 'compound', p_member_type text default null, p_child_name text default null,
  p_guardian_consent boolean default false
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_child text := nullif(trim(p_child_name), '');
begin
  if not exists (select 1 from public.profiles where id = auth.uid()) then
    raise exception 'Finish your profile first';
  end if;
  if not public.member_type_fits(p_kind, p_member_type) then
    raise exception 'This member type does not fit this kind of community';
  end if;
  if v_child is not null and not coalesce(p_guardian_consent, false) then
    raise exception 'A parent or guardian must agree before sharing a child''s name';
  end if;
  if (select count(*) from public.communities where created_by = auth.uid() and status = 'pending') >= 3 then
    raise exception 'You already have communities waiting for approval';
  end if;
  insert into public.communities (name, city, description, created_by, kind)
    values (trim(p_name), nullif(trim(p_city), ''), nullif(trim(p_description), ''), auth.uid(), p_kind)
    returning id into v_id;
  insert into public.memberships (community_id, user_id, role, status, building, unit_number, member_type, child_name, guardian_consent_at)
    values (v_id, auth.uid(), 'leader', 'verified', trim(p_building), nullif(trim(p_unit_number), ''),
            p_member_type, v_child, case when v_child is not null then now() end);
  return v_id;
end;
$$;
revoke execute on function public.create_community(text, text, text, text, text, text, text, text, boolean) from anon;

drop function public.join_community(text, text, text, text, text, text);
create function public.join_community(
  p_code text, p_building text, p_unit_number text, p_proof_path text default null,
  p_member_type text default null, p_child_name text default null, p_guardian_consent boolean default false
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_kind text;
  v_status text;
  v_child text := nullif(trim(p_child_name), '');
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
  if v_child is not null and not coalesce(p_guardian_consent, false) then
    raise exception 'A parent or guardian must agree before sharing a child''s name';
  end if;
  select status into v_status from public.memberships where community_id = v_id and user_id = auth.uid();
  if v_status = 'suspended' then
    raise exception 'Your membership is suspended. Please contact a leader of this community';
  end if;
  if v_status is null then
    insert into public.memberships (community_id, user_id, building, unit_number, proof_path, member_type, child_name, guardian_consent_at)
      values (v_id, auth.uid(), trim(p_building), nullif(trim(p_unit_number), ''), p_proof_path,
              p_member_type, v_child, case when v_child is not null then now() end);
  elsif v_status in ('rejected', 'former') then
    -- Asking again after a rejection, after leaving or after being removed: back to the leaders' queue.
    update public.memberships
      set status = 'pending', role = 'member', building = trim(p_building), unit_number = nullif(trim(p_unit_number), ''),
          member_type = p_member_type, child_name = v_child,
          guardian_consent_at = case when v_child is not null then now() end,
          proof_path = coalesce(p_proof_path, proof_path), note = null, decided_by = null, decided_at = null,
          created_at = now()
      where community_id = v_id and user_id = auth.uid();
  end if;
  return v_id;
end;
$$;
revoke execute on function public.join_community(text, text, text, text, text, text, boolean) from anon;

-- ---------------------------------------------------------------------------
-- Members: list, suspend, reinstate, remove, leave
-- ---------------------------------------------------------------------------

-- Leaders: everyone who is (or was suspended from) the open community.
create or replace function public.list_members()
returns table (
  user_id uuid, full_name text, building text, unit_number text, member_type text,
  role text, status text, joined_at timestamptz, is_founder boolean
) language plpgsql stable security definer set search_path = public as $$
declare
  v_cid uuid := public.current_community();
begin
  if not public.is_admin() then
    raise exception 'Only leaders can see the member list';
  end if;
  return query
    select m.user_id, p.full_name, m.building, m.unit_number, m.member_type, m.role, m.status,
           coalesce(m.decided_at, m.created_at), c.created_by = m.user_id
    from public.memberships m
    join public.profiles p on p.id = m.user_id
    join public.communities c on c.id = m.community_id
    where m.community_id = v_cid and m.status in ('verified', 'suspended')
    order by m.status = 'suspended', m.role = 'leader' desc, p.full_name;
end;
$$;
revoke execute on function public.list_members() from anon;

-- Other verified leaders of a community, not counting this person.
create or replace function public.other_leaders(p_community_id uuid, p_user_id uuid)
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from public.memberships
  where community_id = p_community_id and role = 'leader' and status = 'verified' and user_id <> p_user_id;
$$;
revoke execute on function public.other_leaders(uuid, uuid) from anon, authenticated;

-- Other verified members of a community, not counting this person.
create or replace function public.other_members(p_community_id uuid, p_user_id uuid)
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from public.memberships
  where community_id = p_community_id and status = 'verified' and user_id <> p_user_id;
$$;
revoke execute on function public.other_members(uuid, uuid) from anon, authenticated;

-- p_action: 'suspend' (keeps the membership, blocks access and rejoining), 'reinstate' (suspended back to member)
-- or 'remove' (becomes a former member, who may ask to join again).
create or replace function public.set_member_status(p_user_id uuid, p_action text, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_cid uuid := public.current_community();
  v_member public.memberships;
begin
  if not public.is_admin() then
    raise exception 'Only leaders can change members';
  end if;
  if p_action not in ('suspend', 'reinstate', 'remove') then
    raise exception 'Unknown action';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'Use "Leave community" to leave yourself';
  end if;
  select * into v_member from public.memberships where community_id = v_cid and user_id = p_user_id;
  if v_member.user_id is null then
    raise exception 'Member not found';
  end if;
  if p_user_id = (select created_by from public.communities where id = v_cid) then
    raise exception 'The founder of a community cannot be suspended or removed';
  end if;

  if p_action = 'reinstate' then
    if v_member.status <> 'suspended' then
      raise exception 'Only suspended members can be reinstated';
    end if;
    update public.memberships set status = 'verified', decided_by = auth.uid(), decided_at = now(),
      note = nullif(trim(p_note), '')
      where community_id = v_cid and user_id = p_user_id;
  else
    if v_member.status not in ('verified', 'suspended') then
      raise exception 'Member not found';
    end if;
    update public.memberships
      set status = case when p_action = 'suspend' then 'suspended' else 'former' end,
          role = 'member', decided_by = auth.uid(), decided_at = now(), note = nullif(trim(p_note), '')
      where community_id = v_cid and user_id = p_user_id;
    update public.profiles set current_community_id = null where id = p_user_id and current_community_id = v_cid;
  end if;

  insert into public.audit_log (actor_id, action, target_table, target_id, community_id, details)
    values (auth.uid(), p_action || '_member', 'memberships', p_user_id::text, v_cid,
            jsonb_build_object('note', nullif(trim(p_note), '')));
end;
$$;
revoke execute on function public.set_member_status(uuid, text, text) from anon;

-- Leaving: allowed unless you are the last leader of a community that still has other members.
create or replace function public.leave_community(p_community_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_member public.memberships;
begin
  select * into v_member from public.memberships where community_id = p_community_id and user_id = auth.uid();
  if v_member.user_id is null or v_member.status not in ('verified', 'pending') then
    raise exception 'You are not a member of this community';
  end if;
  if v_member.role = 'leader' and v_member.status = 'verified'
     and public.other_leaders(p_community_id, auth.uid()) = 0
     and public.other_members(p_community_id, auth.uid()) > 0 then
    raise exception 'Make another member a leader before you leave';
  end if;
  if v_member.status = 'pending' then
    -- A request is simply withdrawn. Someone who rejoined after being a member keeps their old posts,
    -- so their row stays as a former member.
    begin
      delete from public.memberships where community_id = p_community_id and user_id = auth.uid();
    exception when foreign_key_violation then
      update public.memberships set status = 'former', role = 'member', decided_at = now()
        where community_id = p_community_id and user_id = auth.uid();
    end;
  else
    update public.memberships set status = 'former', role = 'member', decided_at = now()
      where community_id = p_community_id and user_id = auth.uid();
  end if;
  update public.profiles set current_community_id = null where id = auth.uid() and current_community_id = p_community_id;
  insert into public.audit_log (actor_id, action, target_table, target_id, community_id, details)
    values (auth.uid(), 'leave_community', 'memberships', auth.uid()::text, p_community_id, '{}'::jsonb);
end;
$$;
revoke execute on function public.leave_community(uuid) from anon;

-- Stepping a leader down must not leave a founder without the role, and every change is logged (review item L6).
create or replace function public.set_member_role(p_user_id uuid, p_leader boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_cid uuid := public.current_community();
begin
  if not public.is_admin() then
    raise exception 'Only leaders can change roles';
  end if;
  if not p_leader and p_user_id = (select created_by from public.communities where id = v_cid) then
    raise exception 'The founder of a community stays a leader';
  end if;
  if not p_leader and public.other_leaders(v_cid, p_user_id) = 0 then
    raise exception 'A community needs at least one leader';
  end if;
  update public.memberships set role = case when p_leader then 'leader' else 'member' end
    where community_id = v_cid and user_id = p_user_id and status = 'verified';
  if not found then
    raise exception 'Member not found';
  end if;
  insert into public.audit_log (actor_id, action, target_table, target_id, community_id, details)
    values (auth.uid(), case when p_leader then 'make_leader' else 'remove_leader' end,
            'memberships', p_user_id::text, v_cid, '{}'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------
-- Delete my account
-- ---------------------------------------------------------------------------

-- Files: people may list and delete their own uploads in every bucket, so the app can remove them
-- before the account goes (Supabase does not allow deleting files from SQL).
create policy "own files: list" on storage.objects for select using (
  bucket_id in ('review-photos', 'proofs', 'listing-photos', 'event-photos')
  and (storage.foldername(name))[1] = auth.uid()::text
);
create policy "own files: delete" on storage.objects for delete using (
  bucket_id in ('review-photos', 'proofs')
  and (storage.foldername(name))[1] = auth.uid()::text
);

-- Communities where this person is the only leader while other members remain. They must hand over first.
create or replace function public.communities_needing_leader()
returns table (id uuid, name text) language sql stable security definer set search_path = public as $$
  select c.id, c.name
  from public.memberships m
  join public.communities c on c.id = m.community_id
  where m.user_id = auth.uid() and m.role = 'leader' and m.status = 'verified'
    and public.other_leaders(m.community_id, auth.uid()) = 0
    and public.other_members(m.community_id, auth.uid()) > 0;
$$;
revoke execute on function public.communities_needing_leader() from anon;

-- Deletes the sign-in account; everything that belongs to the person follows through the foreign keys
-- (profile, memberships, reviews and their photos rows, questions, answers, listings, events, RSVPs,
-- notifications). Workers they added stay for the community, without their name.
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = public, auth as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Not signed in';
  end if;
  if exists (select 1 from public.communities_needing_leader()) then
    raise exception 'Make another member a leader before you delete your account';
  end if;
  insert into public.audit_log (actor_id, action, target_table, target_id, details)
    values (null, 'delete_account', 'profiles', v_uid::text, '{}'::jsonb);
  delete from auth.users where id = v_uid;
end;
$$;
revoke execute on function public.delete_my_account() from anon;

notify pgrst, 'reload schema';
