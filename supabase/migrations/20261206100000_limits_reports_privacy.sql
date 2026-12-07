-- Abuse protection and privacy, for the first month after launch (security review items M1, M2, M5, M6, L6).
--
--   * Daily limits per person (last 24 hours): questions, answers, listings, events, reviews and uploads.
--     Leaders are not limited. One spammer can no longer notify 1,000 phones.
--   * Report: any member can report a post. After 3 different reporters it is hidden until a leader looks.
--     Leaders see reported posts on the Admin page and hide them or keep them.
--   * Leaders can hide and show listings, events and reviews too, and every hide or show is logged.
--   * Event guest lists: the organizer sees a guest's phone number only if the guest chose to share it.
--     Leaders still see it.
--   * Ownership proofs are cleared 30 days after a leader decides on the request.

-- ---------------------------------------------------------------------------
-- Daily limits
-- ---------------------------------------------------------------------------

-- TG_ARGV: [0] the author column, [1] the daily limit.
create or replace function public.enforce_daily_limit()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_author uuid;
  v_count int;
begin
  if public.is_admin() then
    return new;
  end if;
  v_author := (to_jsonb(new) ->> tg_argv[0])::uuid;
  execute format('select count(*) from public.%I where %I = $1 and created_at > now() - interval ''1 day''',
                 tg_table_name, tg_argv[0])
    into v_count using v_author;
  if v_count >= tg_argv[1]::int then
    raise exception 'Daily limit reached. Please try again tomorrow' using errcode = 'P0001', hint = 'daily_limit';
  end if;
  return new;
end;
$$;

create trigger questions_daily_limit before insert on public.questions
  for each row execute function public.enforce_daily_limit('author_id', '10');
create trigger answers_daily_limit before insert on public.answers
  for each row execute function public.enforce_daily_limit('author_id', '30');
create trigger listings_daily_limit before insert on public.listings
  for each row execute function public.enforce_daily_limit('seller_id', '10');
create trigger events_daily_limit before insert on public.events
  for each row execute function public.enforce_daily_limit('author_id', '5');
create trigger reviews_daily_limit before insert on public.reviews
  for each row execute function public.enforce_daily_limit('author_id', '10');

-- Uploads: at most 60 files a day per person, across all buckets.
create or replace function public.can_upload_today()
returns boolean language sql stable security definer set search_path = public, storage as $$
  select (select count(*) from storage.objects
          where (storage.foldername(name))[1] = auth.uid()::text
            and created_at > now() - interval '1 day') < 60;
$$;
revoke execute on function public.can_upload_today() from anon;

drop policy "review photos: upload to own folder" on storage.objects;
create policy "review photos: upload to own folder" on storage.objects for insert with check (
  bucket_id = 'review-photos' and public.is_verified() and (storage.foldername(name))[1] = auth.uid()::text
  and public.can_upload_today()
);
drop policy "listing photos: upload to own folder" on storage.objects;
create policy "listing photos: upload to own folder" on storage.objects for insert with check (
  bucket_id = 'listing-photos' and public.is_verified() and (storage.foldername(name))[1] = auth.uid()::text
  and public.can_upload_today()
);
drop policy "event photos: upload to own folder" on storage.objects;
create policy "event photos: upload to own folder" on storage.objects for insert with check (
  bucket_id = 'event-photos' and public.is_verified() and (storage.foldername(name))[1] = auth.uid()::text
  and public.can_upload_today()
);
drop policy "proofs: upload own" on storage.objects;
create policy "proofs: upload own" on storage.objects for insert with check (
  bucket_id = 'proofs' and (storage.foldername(name))[1] = auth.uid()::text and public.can_upload_today()
);

-- ---------------------------------------------------------------------------
-- Hiding and showing posts: leaders, or automatically after reports
-- ---------------------------------------------------------------------------

-- The listing and event guards let leaders hide; report_post() also may, through a setting it turns on
-- for its own transaction only.
create or replace function public.guard_listing_update()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.community_id <> old.community_id or new.seller_id <> old.seller_id or new.created_at <> old.created_at then
    raise exception 'This cannot be changed';
  end if;
  if not public.is_admin() and coalesce(current_setting('lamma.auto_hide', true), '') <> 'on'
     and (new.status = 'hidden' or old.status = 'hidden') and new.status <> old.status then
    raise exception 'Only leaders can hide or show listings';
  end if;
  if new.photo_paths is distinct from old.photo_paths
     and exists (select 1 from unnest(new.photo_paths) p
                 where split_part(p, '/', 1) <> old.seller_id::text and not (p = any (old.photo_paths))) then
    raise exception 'Photos must be the seller''s own';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.guard_event_update()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.community_id <> old.community_id or new.author_id <> old.author_id
     or new.kind <> old.kind or new.created_at <> old.created_at then
    raise exception 'This cannot be changed';
  end if;
  if not public.is_admin() and coalesce(current_setting('lamma.auto_hide', true), '') <> 'on'
     and (new.status = 'hidden' or old.status = 'hidden') and new.status <> old.status then
    raise exception 'Only leaders can hide or show posts';
  end if;
  if new.photo_path is distinct from old.photo_path and new.photo_path is not null
     and split_part(new.photo_path, '/', 1) <> old.author_id::text then
    raise exception 'Photos must be the organizer''s own';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- Internal: hide or show one post of the open community. Returns false when there is no such post.
create or replace function public.apply_post_status(p_kind text, p_id uuid, p_hidden boolean)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  v_cid uuid := public.current_community();
  v_found boolean;
begin
  perform set_config('lamma.auto_hide', 'on', true);
  if p_kind = 'question' then
    update public.questions set status = case when p_hidden then 'hidden' else 'visible' end
      where id = p_id and community_id = v_cid;
  elsif p_kind = 'answer' then
    update public.answers set status = case when p_hidden then 'hidden' else 'visible' end
      where id = p_id and community_id = v_cid;
  elsif p_kind = 'listing' then
    update public.listings set status = case when p_hidden then 'hidden' else 'available' end
      where id = p_id and community_id = v_cid and (p_hidden or status = 'hidden');
  elsif p_kind = 'event' then
    update public.events set status = case when p_hidden then 'hidden' else 'visible' end
      where id = p_id and community_id = v_cid and (p_hidden or status = 'hidden');
  elsif p_kind = 'review' then
    -- A reported review waits as "flagged" (under review); it only comes back if it was published.
    update public.reviews set status = case when p_hidden then 'flagged' else 'visible' end
      where id = p_id and community_id = v_cid and status in ('visible', 'flagged');
  else
    perform set_config('lamma.auto_hide', '', true);
    raise exception 'Unknown post kind';
  end if;
  v_found := found;
  perform set_config('lamma.auto_hide', '', true);
  return v_found;
end;
$$;
revoke execute on function public.apply_post_status(text, uuid, boolean) from anon, authenticated;

-- Leaders hide or show any kind of post. Logged (review item L6).
create or replace function public.set_post_status(p_kind text, p_id uuid, p_hidden boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Only leaders can hide posts';
  end if;
  if not public.apply_post_status(p_kind, p_id, p_hidden) then
    raise exception 'Post not found';
  end if;
  insert into public.audit_log (actor_id, action, target_table, target_id, community_id, details)
    values (auth.uid(), case when p_hidden then 'hide_post' else 'show_post' end,
            p_kind, p_id::text, public.current_community(), '{}'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------
-- Reports
-- ---------------------------------------------------------------------------

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities (id) on delete cascade,
  kind text not null check (kind in ('question', 'answer', 'listing', 'event', 'review')),
  target_id uuid not null,
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  reason text check (reason is null or char_length(reason) <= 500),
  created_at timestamptz not null default now(),
  unique (kind, target_id, reporter_id)
);
create index reports_community_idx on public.reports (community_id, created_at desc);
alter table public.reports enable row level security;
-- Reporters see their own reports; leaders go through list_reports(). Writes only through report_post().
create policy reports_own on public.reports for select using (reporter_id = auth.uid());
revoke all on public.reports from anon, authenticated;
grant select on public.reports to authenticated;

-- Is this post in the open community, and who wrote it?
create or replace function public.post_author(p_kind text, p_id uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select case p_kind
    when 'question' then (select author_id from public.questions where id = p_id and community_id = public.current_community())
    when 'answer' then (select author_id from public.answers where id = p_id and community_id = public.current_community())
    when 'listing' then (select seller_id from public.listings where id = p_id and community_id = public.current_community())
    when 'event' then (select author_id from public.events where id = p_id and community_id = public.current_community())
    when 'review' then (select author_id from public.reviews where id = p_id and community_id = public.current_community())
  end;
$$;
revoke execute on function public.post_author(text, uuid) from anon, authenticated;

create or replace function public.report_post(p_kind text, p_id uuid, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_cid uuid := public.current_community();
  v_author uuid;
begin
  if v_cid is null then
    raise exception 'Only members can report posts';
  end if;
  v_author := public.post_author(p_kind, p_id);
  if v_author is null then
    raise exception 'Post not found';
  end if;
  if v_author = auth.uid() then
    raise exception 'You cannot report your own post';
  end if;
  if (select count(*) from public.reports where reporter_id = auth.uid() and created_at > now() - interval '1 day') >= 20 then
    raise exception 'Daily limit reached. Please try again tomorrow' using hint = 'daily_limit';
  end if;
  insert into public.reports (community_id, kind, target_id, reporter_id, reason)
    values (v_cid, p_kind, p_id, auth.uid(), nullif(trim(p_reason), ''))
    on conflict (kind, target_id, reporter_id) do nothing;
  -- Three different members: hide it until a leader decides.
  if (select count(*) from public.reports where kind = p_kind and target_id = p_id) >= 3 then
    perform public.apply_post_status(p_kind, p_id, true);
  end if;
end;
$$;
revoke execute on function public.report_post(text, uuid, text) from anon;

-- Leaders: reported posts in the open community, most reported first.
create or replace function public.list_reports()
returns table (kind text, target_id uuid, title text, author_name text, reports int, reasons text[],
               hidden boolean, last_reported_at timestamptz, link_id uuid)
language plpgsql stable security definer set search_path = public as $$
declare
  v_cid uuid := public.current_community();
begin
  if not public.is_admin() then
    raise exception 'Only leaders can see reports';
  end if;
  return query
    with grouped as (
      select r.kind, r.target_id, count(*)::int as n,
             array_remove(array_agg(r.reason order by r.created_at desc), null) as reasons,
             max(r.created_at) as last_at
      from public.reports r where r.community_id = v_cid
      group by r.kind, r.target_id
    )
    select g.kind, g.target_id,
           coalesce(q.title, left(a.body, 120), l.title, e.title, left(rv.description, 120)),
           p.full_name, g.n, g.reasons,
           coalesce(q.status = 'hidden', a.status = 'hidden', l.status = 'hidden', e.status = 'hidden', rv.status = 'flagged'),
           g.last_at,
           -- Where the post is shown: the question for an answer, the worker for a review.
           coalesce(a.question_id, rv.worker_id, g.target_id)
    from grouped g
    left join public.questions q on g.kind = 'question' and q.id = g.target_id
    left join public.answers a on g.kind = 'answer' and a.id = g.target_id
    left join public.listings l on g.kind = 'listing' and l.id = g.target_id
    left join public.events e on g.kind = 'event' and e.id = g.target_id
    left join public.reviews rv on g.kind = 'review' and rv.id = g.target_id
    left join public.profiles p on p.id = coalesce(q.author_id, a.author_id, l.seller_id, e.author_id, rv.author_id)
    where coalesce(q.id, a.id, l.id, e.id, rv.id) is not null
    order by g.n desc, g.last_at desc;
end;
$$;
revoke execute on function public.list_reports() from anon;

-- A leader looked at a reported post: keep it (show it again and clear its reports) or hide it (and clear them).
create or replace function public.resolve_reports(p_kind text, p_id uuid, p_hide boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Only leaders can resolve reports';
  end if;
  perform public.set_post_status(p_kind, p_id, p_hide);
  delete from public.reports where kind = p_kind and target_id = p_id and community_id = public.current_community();
end;
$$;
revoke execute on function public.resolve_reports(text, uuid, boolean) from anon;

-- ---------------------------------------------------------------------------
-- Event guests: phone numbers only with the guest's permission
-- ---------------------------------------------------------------------------

alter table public.event_rsvps add column share_phone boolean not null default false;

create or replace function public.set_rsvp_share_phone(p_event_id uuid, p_share boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.event_rsvps set share_phone = coalesce(p_share, false), updated_at = now()
    where event_id = p_event_id and user_id = auth.uid();
  if not found then
    raise exception 'Answer the event first';
  end if;
end;
$$;
revoke execute on function public.set_rsvp_share_phone(uuid, boolean) from anon;

create or replace function public.event_guests(p_event_id uuid)
returns table (user_id uuid, full_name text, phone text, building text, member_type text, status text,
               adults int, children int, ticket_code text, paid boolean, updated_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  v_leader boolean := public.is_admin();
begin
  if not exists (select 1 from public.events e where e.id = p_event_id and e.community_id = public.current_community()
                 and (e.author_id = auth.uid() or v_leader)) then
    raise exception 'Only the organizer can see the guest list';
  end if;
  return query
    select r.user_id, p.full_name,
           case when v_leader or r.share_phone then p.phone end,
           m.building, m.member_type, r.status, r.adults, r.children, r.ticket_code, r.paid, r.updated_at
    from public.event_rsvps r
    join public.profiles p on p.id = r.user_id
    left join public.memberships m on m.community_id = r.community_id and m.user_id = r.user_id
    where r.event_id = p_event_id
    order by r.status, r.updated_at;
end;
$$;

-- ---------------------------------------------------------------------------
-- Ownership proofs: kept 30 days after the decision
-- ---------------------------------------------------------------------------

-- Proof files of the open community whose request was decided more than 30 days ago.
create or replace function public.expired_proofs()
returns table (user_id uuid, proof_path text) language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then
    return;
  end if;
  return query
    select m.user_id, m.proof_path from public.memberships m
    where m.community_id = public.current_community() and m.proof_path is not null
      and m.status <> 'pending' and m.decided_at < now() - interval '30 days';
end;
$$;
revoke execute on function public.expired_proofs() from anon;

-- Leaders may delete those files (the app does it when a leader opens the Admin page), then forget the paths.
create or replace function public.proof_expired(p_path text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.expired_proofs() e where e.proof_path = p_path);
$$;
create policy "proofs: leaders delete expired" on storage.objects for delete using (
  bucket_id = 'proofs' and public.proof_expired(name)
);

create or replace function public.forget_proofs(p_paths text[])
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Only leaders can do this';
  end if;
  update public.memberships set proof_path = null
    where community_id = public.current_community() and proof_path = any (p_paths)
      and status <> 'pending' and decided_at < now() - interval '30 days';
end;
$$;
revoke execute on function public.forget_proofs(text[]) from anon;

notify pgrst, 'reload schema';
