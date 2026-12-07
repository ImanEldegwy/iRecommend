-- Security review, batch 3 (hardening).
--   L1  Members can no longer read a community's invite code; only leaders get it, through my_invite_code().
--   L2  The anonymous (signed-out) role loses every right on app tables, sequences and privileged functions.
--   L4  my_orphan_files() lists a person's uploads that no post uses any more, so the app can delete them.
--   L5  worker_trade_stats stays a definer view on purpose: reviews' rating columns are not readable
--       directly, and the view only returns visible reviews of the open community (see 20261205090000).

-- ---------------------------------------------------------------------------
-- L1: hide invite_code from plain members
-- ---------------------------------------------------------------------------
revoke select on public.communities from authenticated, anon;
grant select (id, name, city, description, status, created_by, decision_note, decided_by, decided_at,
              created_at, theme, kind)
  on public.communities to authenticated;

-- ---------------------------------------------------------------------------
-- L2: nothing for signed-out visitors
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke execute on functions from anon;

-- Privileged (security definer) functions run with the owner's rights, so only signed-in people may
-- call them. Trigger functions are unaffected: triggers do not check execute rights.
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef
  loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
    if exists (select 1 from pg_roles where rolname = 'service_role') then
      execute format('grant execute on function %s to service_role', f.sig);
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- L4: leftover uploads
-- ---------------------------------------------------------------------------
-- Files someone picked but never posted, or that a post stopped using, stay in storage. This lists the
-- caller's own files older than a day that nothing points to; the app removes them through the Storage API.
create or replace function public.my_orphan_files()
returns table (bucket text, path text)
language sql stable security definer set search_path = public, storage
as $$
  select o.bucket_id::text, o.name::text
  from storage.objects o
  where auth.uid() is not null
    and (storage.foldername(o.name))[1] = auth.uid()::text
    and o.bucket_id in ('review-photos', 'listing-photos', 'event-photos', 'proofs')
    and o.created_at < now() - interval '1 day'
    and not exists (select 1 from public.review_photos rp where rp.path = o.name)
    and not exists (select 1 from public.listings l where o.name = any (l.photo_paths))
    and not exists (select 1 from public.events e where e.photo_path = o.name)
    and not exists (select 1 from public.memberships m where m.proof_path = o.name)
    and not exists (select 1 from public.verification_requests v where v.proof_path = o.name)
  limit 100;
$$;
revoke execute on function public.my_orphan_files() from public, anon;
grant execute on function public.my_orphan_files() to authenticated;
