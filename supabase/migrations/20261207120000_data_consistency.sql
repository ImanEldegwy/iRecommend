-- Data consistency (Iman, 2026-12-07).
--   * Members update their own details: name and phone (already allowed on profiles), and now their place
--     in the open community (building/unit, member type, child's name) through update_my_membership().
--     Every change of place is logged, so leaders can see who moved.
--   * Recommendations (workers): before adding one, similar_workers() finds existing ones with the same
--     phone or a similar name, so members open the existing one instead of adding a duplicate.
--   * Whoever added a recommendation, or a leader, can fix its name, phone and categories (update_worker()).
--   * Leaders merge two duplicates into one (merge_workers()): reviews, categories and Ask links move over.

-- ---------------------------------------------------------------------------
-- My place in the community
-- ---------------------------------------------------------------------------
create or replace function public.update_my_membership(
  p_building text, p_unit_number text, p_member_type text default null,
  p_child_name text default null, p_guardian_consent boolean default false
) returns void language plpgsql security definer set search_path = public as $$
declare
  v_cid uuid := public.current_community();
  v_kind text;
  v_old public.memberships;
  v_child text := nullif(trim(p_child_name), '');
begin
  if v_cid is null then
    raise exception 'Open a community first';
  end if;
  select kind into v_kind from public.communities where id = v_cid;
  select * into v_old from public.memberships where community_id = v_cid and user_id = auth.uid();
  if v_old.user_id is null or v_old.status <> 'verified' then
    raise exception 'Only members can change their details';
  end if;
  if nullif(trim(p_building), '') is null or char_length(trim(p_building)) > 40
     or char_length(coalesce(trim(p_unit_number), '')) > 20 or char_length(coalesce(v_child, '')) > 80 then
    raise exception 'Please check your details';
  end if;
  if not public.member_type_fits(v_kind, p_member_type) then
    raise exception 'This member type does not fit this kind of community';
  end if;
  if v_kind = 'compound' and nullif(trim(p_unit_number), '') is null then
    raise exception 'Unit number is required';
  end if;
  if p_member_type is distinct from 'parent' then
    v_child := null;
  end if;
  if v_child is not null and v_child is distinct from v_old.child_name and not coalesce(p_guardian_consent, false) then
    raise exception 'A parent or guardian must agree before sharing a child''s name';
  end if;
  update public.memberships
    set building = trim(p_building), unit_number = nullif(trim(p_unit_number), ''), member_type = p_member_type,
        child_name = v_child,
        guardian_consent_at = case when v_child is null then null
                                   when v_child is distinct from v_old.child_name then now()
                                   else guardian_consent_at end
    where community_id = v_cid and user_id = auth.uid();
  if (v_old.building, v_old.unit_number, v_old.member_type, v_old.child_name)
     is distinct from (trim(p_building), nullif(trim(p_unit_number), ''), p_member_type, v_child) then
    insert into public.audit_log (actor_id, action, target_table, target_id, community_id, details)
      values (auth.uid(), 'update_place', 'memberships', auth.uid()::text, v_cid,
              jsonb_build_object('from', jsonb_build_object('building', v_old.building, 'unit', v_old.unit_number, 'type', v_old.member_type),
                                 'to', jsonb_build_object('building', trim(p_building), 'unit', nullif(trim(p_unit_number), ''), 'type', p_member_type)));
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Duplicate recommendations
-- ---------------------------------------------------------------------------
-- A name in a comparable form: lower case, Arabic letter variants unified (أ إ آ ٱ -> ا, ة -> ه, ى -> ي,
-- ؤ -> و, ئ -> ي), diacritics and tatweel dropped, punctuation to spaces, common titles removed.
create or replace function public.normalize_name(p text)
returns text language sql immutable parallel safe as $$
  select trim(regexp_replace(
    regexp_replace(
      ' ' || regexp_replace(
        translate(lower(coalesce(p, '')), 'أإآٱةىؤئ', 'ااااهيوي'),
        '[ً-ٰٟـ]', '', 'g')
      || ' ',
      '[^[:alnum:]؀-ۿ]+', ' ', 'g'),
    '\s(mr|mrs|ms|dr|eng|mister|el|al|ال?استاذ|استاذ|است|ا|م|د|المعلم|معلم|الاسطي|اسطي|الحاج|حاج|عم|الريس|ريس|مستر|الدكتور|دكتور|المهندس|مهندس|شركه|محل|مكتب)(?=\s)', ' ', 'g'))
$$;

-- Recommendations in the open community with the same phone, or a name that looks the same.
create or replace function public.similar_workers(p_name text, p_phone text default null)
returns table (id uuid, name text, phone text, match text)
language sql stable security definer set search_path = public as $$
  with q as (select public.normalize_name(p_name) as n),
  w as (
    select wk.id, wk.name, wk.phone, public.normalize_name(wk.name) as n
    from public.workers wk
    where wk.community_id = public.current_community() and wk.merged_into is null
  )
  select w.id, w.name, w.phone,
         case when p_phone is not null and w.phone = p_phone then 'phone' else 'name' end
  from w, q
  where public.is_verified() and (
    (p_phone is not null and w.phone = p_phone)
    or (char_length(q.n) >= 3 and (
         w.n = q.n
         or (char_length(q.n) >= 5 and position(q.n in w.n) > 0)
         or (char_length(w.n) >= 5 and position(w.n in q.n) > 0)
         -- Same first two words ("Ahmed Hassan" vs "Ahmed Hassan Ali").
         or (split_part(q.n, ' ', 2) <> '' and split_part(w.n, ' ', 2) <> ''
             and split_part(q.n, ' ', 1) = split_part(w.n, ' ', 1)
             and split_part(q.n, ' ', 2) = split_part(w.n, ' ', 2))))
  )
  order by (p_phone is not null and w.phone = p_phone) desc, w.name
  limit 5;
$$;

-- ---------------------------------------------------------------------------
-- Fixing a recommendation
-- ---------------------------------------------------------------------------
create or replace function public.update_worker(p_worker_id uuid, p_name text, p_phone text, p_trade_ids int[])
returns void language plpgsql security definer set search_path = public as $$
declare
  v_cid uuid := public.current_community();
  v_old public.workers;
begin
  select * into v_old from public.workers where id = p_worker_id and community_id = v_cid and merged_into is null;
  if v_old.id is null then
    raise exception 'Recommendation not found';
  end if;
  if not (public.is_admin() or (public.is_verified() and v_old.created_by = auth.uid())) then
    raise exception 'Only the person who added it or a leader can change it';
  end if;
  if char_length(trim(coalesce(p_name, ''))) not between 2 and 100 or p_phone !~ '^\+?[0-9]{8,15}$' then
    raise exception 'Please check the name and phone';
  end if;
  if coalesce(array_length(p_trade_ids, 1), 0) = 0 then
    raise exception 'Choose at least one category';
  end if;
  if exists (select 1 from public.workers where community_id = v_cid and phone = p_phone and id <> p_worker_id) then
    raise exception 'Another recommendation already has this phone number' using hint = 'duplicate_phone';
  end if;
  update public.workers set name = trim(p_name), phone = p_phone where id = p_worker_id;
  -- Categories that still have reviews stay, so no review loses its category.
  delete from public.worker_trades wt where wt.worker_id = p_worker_id and not (wt.trade_id = any (p_trade_ids))
    and not exists (select 1 from public.reviews r where r.worker_id = p_worker_id and r.trade_id = wt.trade_id);
  insert into public.worker_trades (worker_id, trade_id)
    select p_worker_id, t.id from public.trades t where t.id = any (p_trade_ids)
    on conflict do nothing;
  insert into public.audit_log (actor_id, action, target_table, target_id, community_id, details)
    values (auth.uid(), 'update_worker', 'workers', p_worker_id::text, v_cid,
            jsonb_build_object('from', jsonb_build_object('name', v_old.name, 'phone', v_old.phone),
                               'to', jsonb_build_object('name', trim(p_name), 'phone', p_phone)));
end;
$$;

-- ---------------------------------------------------------------------------
-- Merging duplicates (leaders)
-- ---------------------------------------------------------------------------
create or replace function public.merge_workers(p_from uuid, p_into uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_cid uuid := public.current_community();
begin
  if not public.is_admin() then
    raise exception 'Only leaders can merge recommendations';
  end if;
  if p_from = p_into then
    raise exception 'Choose two different recommendations';
  end if;
  if (select count(*) from public.workers where id in (p_from, p_into) and community_id = v_cid and merged_into is null) <> 2 then
    raise exception 'Recommendation not found';
  end if;
  insert into public.worker_trades (worker_id, trade_id)
    select p_into, trade_id from public.worker_trades where worker_id = p_from
    on conflict do nothing;
  update public.reviews set worker_id = p_into where worker_id = p_from;
  update public.answers set worker_id = p_into where worker_id = p_from;
  update public.workers set merged_into = p_into where merged_into = p_from;
  update public.workers set merged_into = p_into where id = p_from;
  insert into public.audit_log (actor_id, action, target_table, target_id, community_id, details)
    values (auth.uid(), 'merge_worker', 'workers', p_from::text, v_cid, jsonb_build_object('into', p_into));
end;
$$;

revoke execute on function public.update_my_membership(text, text, text, text, boolean) from public, anon;
revoke execute on function public.similar_workers(text, text) from public, anon;
revoke execute on function public.update_worker(uuid, text, text, int[]) from public, anon;
revoke execute on function public.merge_workers(uuid, uuid) from public, anon;
grant execute on function public.update_my_membership(text, text, text, text, boolean) to authenticated;
grant execute on function public.similar_workers(text, text) to authenticated;
grant execute on function public.update_worker(uuid, text, text, int[]) to authenticated;
grant execute on function public.merge_workers(uuid, uuid) to authenticated;

notify pgrst, 'reload schema';
