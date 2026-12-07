-- A record of every agreement each person accepted: which version of the privacy policy, terms
-- and (during private testing) the beta tester confidentiality agreement, and when.
-- profiles.consented_at / consent_version only hold the latest acceptance; this keeps the history,
-- so Lamma can show who agreed to what and when. Rows go with the account when it is deleted.

create table public.consent_records (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  version text not null check (char_length(version) <= 20),
  accepted_at timestamptz not null default now()
);
create index consent_records_user on public.consent_records (user_id, accepted_at desc);

alter table public.consent_records enable row level security;
revoke all on public.consent_records from anon, authenticated;
grant select on public.consent_records to authenticated;

-- People see their own acceptances; platform admins see everyone's. Nobody writes rows directly.
create policy consent_records_read on public.consent_records for select to authenticated
  using (user_id = auth.uid() or public.is_platform_admin());

create or replace function public.record_consent()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.consent_version is not null and (
    tg_op = 'INSERT'
    or new.consent_version is distinct from old.consent_version
    or new.consented_at is distinct from old.consented_at
  ) then
    insert into public.consent_records (user_id, version, accepted_at)
    values (new.id, new.consent_version, coalesce(new.consented_at, now()));
  end if;
  return new;
end;
$$;
revoke execute on function public.record_consent() from public, anon, authenticated;

create trigger profiles_record_consent after insert or update of consent_version, consented_at on public.profiles
  for each row execute function public.record_consent();

-- Earlier acceptances, so the history starts complete.
insert into public.consent_records (user_id, version, accepted_at)
select id, consent_version, consented_at from public.profiles
where consent_version is not null and consented_at is not null;
