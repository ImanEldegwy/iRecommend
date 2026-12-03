-- New reviews wait for an admin before neighbors can see them.
-- Reviews already published stay visible. An author's edit sends the review back for approval.

alter table public.reviews drop constraint if exists reviews_status_check;
alter table public.reviews
  add constraint reviews_status_check check (status in ('pending', 'visible', 'rejected', 'hidden', 'flagged')),
  alter column status set default 'pending',
  add column moderation_note text check (moderation_note is null or char_length(moderation_note) <= 500),
  add column moderated_by uuid references public.profiles (id) on delete set null,
  add column moderated_at timestamptz;
create index reviews_pending_idx on public.reviews (created_at) where status = 'pending';

-- Owners can only create reviews that wait for approval.
drop policy reviews_insert on public.reviews;
create policy reviews_insert on public.reviews for insert with check (
  public.is_verified() and author_id = auth.uid() and status = 'pending'
);

-- Authors can read why a review was not approved.
grant select (moderation_note, moderated_at) on public.reviews to authenticated;

-- Photos are readable only alongside a review the reader can see (published, own, or admin).
drop policy photos_select on public.review_photos;
create policy photos_select on public.review_photos for select using (
  public.is_verified() and exists (select 1 from public.reviews r where r.id = review_id)
);

-- Keep history on edits; an author's content edit goes back to the approval queue.
create or replace function public.keep_review_history()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (to_jsonb(old) - 'status' - 'edited_at' - 'moderation_note' - 'moderated_by' - 'moderated_at')
     is distinct from (to_jsonb(new) - 'status' - 'edited_at' - 'moderation_note' - 'moderated_by' - 'moderated_at') then
    insert into public.review_edits (review_id, previous) values (old.id, to_jsonb(old));
    new.edited_at := now();
    if not public.is_admin() and old.status in ('visible', 'rejected') then
      new.status := 'pending';
      new.moderation_note := null;
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.decide_review(p_review_id uuid, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can approve reviews';
  end if;
  update public.reviews
    set status = case when p_approve then 'visible' else 'rejected' end,
        moderation_note = nullif(trim(p_note), ''),
        moderated_by = auth.uid(),
        moderated_at = now()
    where id = p_review_id and status = 'pending';
  if not found then
    raise exception 'Review not found or already decided';
  end if;
  insert into public.audit_log (actor_id, action, target_table, target_id, details)
    values (auth.uid(), case when p_approve then 'approve_review' else 'reject_review' end,
            'reviews', p_review_id::text, jsonb_build_object('note', p_note));
end;
$$;

create or replace function public.list_pending_reviews()
returns table (
  id uuid, worker_id uuid, worker_name text, worker_phone text, trade_id int,
  author_name text, author_building text, job_date date,
  rating_overall smallint, rating_quality smallint, rating_price smallint,
  rating_punctuality smallint, rating_cleanliness smallint,
  price_level text, amount_egp int, description text, would_hire_again boolean,
  created_at timestamptz, edited_at timestamptz, photo_paths text[], author_review_count int
) language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can see reviews waiting for approval';
  end if;
  return query
    select r.id, r.worker_id, w.name, w.phone, r.trade_id,
           p.full_name, p.building, r.job_date,
           r.rating_overall, r.rating_quality, r.rating_price, r.rating_punctuality, r.rating_cleanliness,
           r.price_level, r.amount_egp, r.description, r.would_hire_again,
           r.created_at, r.edited_at,
           coalesce((select array_agg(ph.path order by ph.created_at) from public.review_photos ph where ph.review_id = r.id), '{}'),
           (select count(*)::int from public.reviews r2 where r2.author_id = r.author_id and r2.worker_id = r.worker_id)
    from public.reviews r
    join public.workers w on w.id = r.worker_id
    join public.profiles p on p.id = r.author_id
    where r.status = 'pending'
    order by r.created_at;
end;
$$;

revoke execute on function public.decide_review(uuid, boolean, text) from anon, public;
revoke execute on function public.list_pending_reviews() from anon, public;
grant execute on function public.decide_review(uuid, boolean, text) to authenticated;
grant execute on function public.list_pending_reviews() to authenticated;
