-- Adding a recommendation and its first review in one step (Iman, 2026-12-08).
-- Both are saved together or not at all, so there are no recommendations without a review. Reviewing an
-- existing recommendation works as before (its own page).

create or replace function public.add_worker_with_review(
  p_name text, p_phone text, p_trade_ids int[], p_trade_id int, p_job_date date,
  p_rating_overall int, p_rating_quality int, p_rating_price int, p_rating_punctuality int, p_rating_cleanliness int,
  p_price_level text, p_amount_egp int, p_description text, p_would_hire_again boolean,
  p_photo_paths text[], p_photo_hashes text[]
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_cid uuid := public.current_community();
  v_worker uuid;
  v_review uuid;
  v_n int := coalesce(array_length(p_photo_paths, 1), 0);
begin
  if v_cid is null or not public.is_verified() then
    raise exception 'Only members can add recommendations';
  end if;
  if coalesce(array_length(p_trade_ids, 1), 0) = 0 or not (p_trade_id = any (p_trade_ids))
     or (select count(*) from public.trades where id = any (p_trade_ids)) <> (select count(distinct x) from unnest(p_trade_ids) x) then
    raise exception 'Choose at least one category';
  end if;
  if v_n < 1 or v_n > 6 or v_n <> coalesce(array_length(p_photo_hashes, 1), 0) then
    raise exception 'Add 1 to 6 photos';
  end if;
  -- Photos must be ones this member uploaded to their own folder.
  if exists (select 1 from unnest(p_photo_paths) p where p not like auth.uid()::text || '/%' or p like '%..%')
     or exists (select 1 from unnest(p_photo_hashes) h where h !~ '^[0-9a-f]{64}$') then
    raise exception 'Photos not allowed';
  end if;

  -- The phone trigger stores one form and links the provider; a number already listed here is refused.
  begin
    insert into public.workers (name, phone, community_id, created_by)
      values (trim(p_name), p_phone, v_cid, auth.uid())
      returning id into v_worker;
  exception when unique_violation then
    raise exception 'This phone number is already listed' using hint = 'duplicate_phone';
  end;
  insert into public.worker_trades (worker_id, trade_id)
    select v_worker, x from (select distinct unnest(p_trade_ids) x) t;

  insert into public.reviews (worker_id, author_id, community_id, trade_id, job_date, rating_overall, rating_quality,
                              rating_price, rating_punctuality, rating_cleanliness, price_level, amount_egp, description,
                              would_hire_again, status)
    values (v_worker, auth.uid(), v_cid, p_trade_id, p_job_date, p_rating_overall, p_rating_quality, p_rating_price,
            p_rating_punctuality, p_rating_cleanliness, p_price_level, p_amount_egp, trim(p_description),
            p_would_hire_again, 'pending')
    returning id into v_review;
  insert into public.review_photos (review_id, path, sha256)
    select v_review, p, h from unnest(p_photo_paths, p_photo_hashes) as u(p, h);
  return v_worker;
end;
$$;

revoke execute on function public.add_worker_with_review(text, text, int[], int, date, int, int, int, int, int, text, int, text, boolean, text[], text[]) from public, anon;
grant execute on function public.add_worker_with_review(text, text, int[], int, date, int, int, int, int, int, text, int, text, boolean, text[], text[]) to authenticated;

notify pgrst, 'reload schema';
