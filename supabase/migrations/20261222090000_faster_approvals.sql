-- Faster approvals, for when many people join a community at once:
--   * approve_owners(): a leader approves several waiting people in one go.
--   * Members get a note in the app when a leader approves them.

-- ---------------------------------------------------------------------------
-- "You're in" note
-- ---------------------------------------------------------------------------
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('new_question', 'new_answer', 'event_invite', 'best_answer',
                  'listing_booking', 'booking_accepted', 'booking_declined', 'booking_cancelled', 'offer_redeemed',
                  'member_approved'));
-- This one is about the community itself (community_id is always set), so it has no other target.
alter table public.notifications drop constraint if exists notifications_target_check;
alter table public.notifications add constraint notifications_target_check
  check (kind = 'member_approved'
         or question_id is not null or event_id is not null or listing_id is not null or offer_claim_id is not null);

create or replace function public.notify_member_approved()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.notifications (user_id, kind, actor_id, community_id)
    values (new.user_id, 'member_approved', new.decided_by, new.community_id);
  return new;
end;
$$;
revoke execute on function public.notify_member_approved() from anon, authenticated, public;

create trigger memberships_notify_approved after update of status on public.memberships
  for each row when (old.status = 'pending' and new.status = 'verified')
  execute function public.notify_member_approved();

-- ---------------------------------------------------------------------------
-- Approve several at once
-- ---------------------------------------------------------------------------
-- Same rules as decide_owner(), one person at a time. Someone who can't be approved (their unit is full,
-- or another leader has just decided) is skipped and stays as they are, without stopping the others.
-- Returns how many were approved.
create function public.approve_owners(p_profile_ids uuid[])
returns int language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_done int := 0;
begin
  if not public.is_admin() then
    raise exception 'Only leaders can approve members';
  end if;
  if coalesce(cardinality(p_profile_ids), 0) > 500 then
    raise exception 'Too many people at once';
  end if;
  for v_id in select distinct unnest(p_profile_ids) loop
    begin
      perform public.decide_owner(v_id, true, null);
      v_done := v_done + 1;
    exception when raise_exception then
      null;
    end;
  end loop;
  return v_done;
end;
$$;
revoke execute on function public.approve_owners(uuid[]) from anon, public;
grant execute on function public.approve_owners(uuid[]) to authenticated;

notify pgrst, 'reload schema';
