-- Ask: best answer, "Solved" and thanks (Iman, 2026-12-13).
--
-- The asker can mark one answer as the one that helped; the question then shows as solved and the answer's author
-- gets a notification. Any neighbor can thank an answer once (🙏), which is shown as a count on the answer.
--
-- Gotcha for queries: questions and answers now point at each other, and answer_thanks links answers to profiles,
-- so embeds need a hint: answers!answers_question_id_fkey(...) from questions, profiles!answers_author_id_fkey(...)
-- from answers.

alter table public.questions add column best_answer_id uuid references public.answers (id) on delete set null;

create table public.answer_thanks (
  answer_id uuid not null references public.answers (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  community_id uuid not null references public.communities (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (answer_id, user_id)
);
create index answer_thanks_community_idx on public.answer_thanks (community_id);

alter table public.answer_thanks enable row level security;
-- Thanks are visible inside the community; changes go through toggle_answer_thanks().
create policy answer_thanks_select on public.answer_thanks for select using (community_id = public.current_community());
revoke all on public.answer_thanks from anon, authenticated;
grant select on public.answer_thanks to authenticated;

-- Notifications for a best answer.
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('new_question', 'new_answer', 'event_invite', 'best_answer'));

-- The asker marks (or, with null, clears) the answer that helped.
create or replace function public.set_best_answer(p_question_id uuid, p_answer_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_q public.questions;
  v_a public.answers;
begin
  select * into v_q from public.questions
  where id = p_question_id and community_id = public.current_community() and status = 'visible';
  if v_q.id is null or v_q.author_id <> auth.uid() or not public.is_verified() then
    raise exception 'Only the person who asked can pick the best answer';
  end if;
  if p_answer_id is not null then
    select * into v_a from public.answers
    where id = p_answer_id and question_id = p_question_id and status = 'visible';
    if v_a.id is null then
      raise exception 'Answer not found';
    end if;
  end if;
  if v_q.best_answer_id is not distinct from p_answer_id then
    return;
  end if;
  update public.questions set best_answer_id = p_answer_id where id = p_question_id;
  if v_a.id is not null and v_a.author_id <> auth.uid() then
    insert into public.notifications (user_id, kind, question_id, actor_id, community_id)
    values (v_a.author_id, 'best_answer', p_question_id, auth.uid(), v_q.community_id);
  end if;
end;
$$;

-- Thank an answer, or take the thanks back. Returns true when the answer is now thanked by you.
create or replace function public.toggle_answer_thanks(p_answer_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  v_a public.answers;
begin
  select a.* into v_a from public.answers a
  join public.questions q on q.id = a.question_id
  where a.id = p_answer_id and a.status = 'visible' and q.status = 'visible'
    and a.community_id = public.current_community();
  if v_a.id is null or not public.is_verified() then
    raise exception 'Answer not found';
  end if;
  if v_a.author_id = auth.uid() then
    raise exception 'You cannot thank your own answer';
  end if;
  delete from public.answer_thanks where answer_id = p_answer_id and user_id = auth.uid();
  if found then
    return false;
  end if;
  insert into public.answer_thanks (answer_id, user_id, community_id) values (p_answer_id, auth.uid(), v_a.community_id);
  return true;
end;
$$;

revoke all on function public.set_best_answer(uuid, uuid) from public, anon;
revoke all on function public.toggle_answer_thanks(uuid) from public, anon;
grant execute on function public.set_best_answer(uuid, uuid) to authenticated;
grant execute on function public.toggle_answer_thanks(uuid) to authenticated;

notify pgrst, 'reload schema';
