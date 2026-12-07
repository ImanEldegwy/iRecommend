-- Events and campaigns need a leader's approval before the community sees them (Iman, 2026-12-07).
--   * A member's new post starts as 'pending'; only its author and the community's leaders see it.
--   * Leaders approve (it goes live) or reject it (only the author sees it, with the leader's note).
--   * Posts by leaders go live straight away. Posts already live stay live.
-- New communities already wait for a platform admin (decide_community), unchanged.

alter table public.events drop constraint events_status_check;
alter table public.events add constraint events_status_check
  check (status in ('pending', 'visible', 'cancelled', 'hidden', 'rejected'));
alter table public.events
  add column decision_note text check (decision_note is null or char_length(decision_note) <= 500),
  add column decided_by uuid references public.profiles (id) on delete set null,
  add column decided_at timestamptz;
grant select (decision_note, decided_at) on public.events to authenticated;
create index events_pending_idx on public.events (community_id, created_at) where status = 'pending';

-- Whatever the app sends, a member's new post waits for approval.
create or replace function public.event_starts_pending()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.status := case when public.is_admin() then 'visible' else 'pending' end;
  new.decision_note := null;
  new.decided_by := null;
  new.decided_at := null;
  return new;
end;
$$;
revoke execute on function public.event_starts_pending() from public, anon, authenticated;
create trigger events_start_pending before insert on public.events
  for each row execute function public.event_starts_pending();

drop policy events_insert on public.events;
create policy events_insert on public.events for insert with check (
  community_id = public.current_community() and author_id = auth.uid() and status in ('pending', 'visible')
  and (photo_path is null or split_part(photo_path, '/', 1) = auth.uid()::text)
);

-- Members see live and cancelled posts; authors also see their own pending, rejected or hidden ones.
drop policy events_select on public.events;
create policy events_select on public.events for select using (
  community_id = public.current_community()
  and (status in ('visible', 'cancelled') or public.is_admin() or author_id = auth.uid())
);

-- Authors cannot approve, un-reject or un-hide their own posts.
create or replace function public.guard_event_update()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.community_id <> old.community_id or new.author_id <> old.author_id
     or new.kind <> old.kind or new.created_at <> old.created_at then
    raise exception 'This cannot be changed';
  end if;
  if new.decided_by is distinct from old.decided_by or new.decided_at is distinct from old.decided_at
     or new.decision_note is distinct from old.decision_note then
    if coalesce(current_setting('lamma.deciding', true), '') <> 'on' then
      raise exception 'This cannot be changed';
    end if;
  end if;
  if not public.is_admin() and coalesce(current_setting('lamma.auto_hide', true), '') <> 'on'
     and new.status <> old.status
     and (new.status in ('hidden', 'pending', 'rejected') or old.status in ('hidden', 'pending', 'rejected')) then
    raise exception 'Only leaders can approve, hide or show posts';
  end if;
  if new.photo_path is distinct from old.photo_path and new.photo_path is not null
     and split_part(new.photo_path, '/', 1) <> old.author_id::text then
    raise exception 'Photos must be the organizer''s own';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.decide_event(p_event_id uuid, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_cid uuid := public.current_community();
  v_rows int;
begin
  if not public.is_admin() then
    raise exception 'Only leaders can approve events';
  end if;
  perform set_config('lamma.deciding', 'on', true);
  update public.events
    set status = case when p_approve then 'visible' else 'rejected' end,
        decision_note = nullif(trim(p_note), ''), decided_by = auth.uid(), decided_at = now()
    where id = p_event_id and community_id = v_cid and status = 'pending';
  get diagnostics v_rows = row_count;
  perform set_config('lamma.deciding', '', true);
  if v_rows = 0 then
    raise exception 'Event not found or already decided';
  end if;
  insert into public.audit_log (actor_id, action, target_table, target_id, community_id, details)
    values (auth.uid(), case when p_approve then 'approve_event' else 'reject_event' end,
            'events', p_event_id::text, v_cid, jsonb_build_object('note', nullif(trim(p_note), '')));
end;
$$;
revoke execute on function public.decide_event(uuid, boolean, text) from public, anon;
grant execute on function public.decide_event(uuid, boolean, text) to authenticated;

notify pgrst, 'reload schema';
