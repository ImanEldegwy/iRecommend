-- What neighbors said about a provider in a WhatsApp group (Iman, 2026-12-14). Imported recommendations carry a short,
-- anonymous quote instead of a made-up review: no stars or price that nobody gave. Shown on the provider page.
alter table public.workers
  add column if not exists group_note text check (group_note is null or char_length(group_note) between 3 and 500),
  add column if not exists group_source text check (group_source is null or char_length(group_source) between 2 and 80);

notify pgrst, 'reload schema';

-- Only a leader of the community (or the SQL editor, which runs without a signed-in user) may set the note, so a member
-- can't post words as "what neighbors said".
create or replace function public.workers_group_note_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if tg_op = 'INSERT' then
      new.group_note := null; new.group_source := null;
    else
      new.group_note := old.group_note; new.group_source := old.group_source;
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function public.workers_group_note_guard() from public, anon, authenticated;
drop trigger if exists workers_group_note_guard on public.workers;
create trigger workers_group_note_guard before insert or update of group_note, group_source on public.workers
  for each row execute function public.workers_group_note_guard();
