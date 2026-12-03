-- In-app notifications for "Ask the neighbors":
--   * a new question notifies every verified owner (except the person asking)
--   * a new answer notifies the person who asked and everyone else who answered that question

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('new_question', 'new_answer')),
  question_id uuid not null references public.questions (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;

alter table public.notifications enable row level security;
create policy notifications_own on public.notifications for select using (user_id = auth.uid());
create policy notifications_mark_read on public.notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());
-- Rows are only created by the triggers below; owners can only mark their own as read.
revoke insert, delete, update on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;
revoke all on public.notifications from anon;

create or replace function public.notify_new_question()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.notifications (user_id, kind, question_id, actor_id)
  select p.id, 'new_question', new.id, new.author_id
  from public.profiles p
  where p.id <> new.author_id and (p.status = 'verified' or p.role = 'admin');
  return new;
end;
$$;
create trigger questions_notify after insert on public.questions
  for each row execute function public.notify_new_question();

create or replace function public.notify_new_answer()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.notifications (user_id, kind, question_id, actor_id)
  select distinct u, 'new_answer', new.question_id, new.author_id
  from (
    select q.author_id as u from public.questions q where q.id = new.question_id
    union
    select a.author_id from public.answers a where a.question_id = new.question_id and a.status = 'visible'
  ) people
  where u <> new.author_id;
  return new;
end;
$$;
create trigger answers_notify after insert on public.answers
  for each row execute function public.notify_new_answer();

notify pgrst, 'reload schema';
