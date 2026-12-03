-- "Ask the neighbors": verified owners post questions and answer each other.
-- Posts go live straight away; admins can hide anything inappropriate.

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  trade_id int references public.trades (id),
  title text not null check (char_length(title) between 5 and 200),
  body text check (body is null or char_length(body) <= 4000),
  status text not null default 'visible' check (status in ('visible', 'hidden')),
  created_at timestamptz not null default now(),
  last_activity_at timestamptz not null default now()
);
create index questions_activity_idx on public.questions (last_activity_at desc) where status = 'visible';

create table public.answers (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions (id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 2 and 4000),
  worker_id uuid references public.workers (id) on delete set null,
  status text not null default 'visible' check (status in ('visible', 'hidden')),
  created_at timestamptz not null default now()
);
create index answers_question_idx on public.answers (question_id, created_at);

-- A new answer bumps the question to the top of the list.
create or replace function public.bump_question()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.questions set last_activity_at = now() where id = new.question_id;
  return new;
end;
$$;
create trigger answers_bump_question after insert on public.answers
  for each row execute function public.bump_question();

alter table public.questions enable row level security;
alter table public.answers enable row level security;

create policy questions_select on public.questions for select using (
  public.is_verified() and (status = 'visible' or author_id = auth.uid() or public.is_admin())
);
create policy questions_insert on public.questions for insert with check (
  public.is_verified() and author_id = auth.uid() and status = 'visible'
);
create policy questions_delete_own on public.questions for delete using (author_id = auth.uid() or public.is_admin());
create policy questions_admin on public.questions for update using (public.is_admin()) with check (public.is_admin());

create policy answers_select on public.answers for select using (
  public.is_verified() and (status = 'visible' or author_id = auth.uid() or public.is_admin())
  and exists (select 1 from public.questions q where q.id = question_id)
);
create policy answers_insert on public.answers for insert with check (
  public.is_verified() and author_id = auth.uid() and status = 'visible'
  and exists (select 1 from public.questions q where q.id = question_id and q.status = 'visible')
);
create policy answers_delete_own on public.answers for delete using (author_id = auth.uid() or public.is_admin());
create policy answers_admin on public.answers for update using (public.is_admin()) with check (public.is_admin());

-- Only admins change anything after posting, and only the status.
revoke update on public.questions, public.answers from authenticated;
grant update (status) on public.questions, public.answers to authenticated;
revoke all on public.questions, public.answers from anon;

-- Hiding is logged like other admin decisions.
create or replace function public.set_post_status(p_kind text, p_id uuid, p_hidden boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can hide posts';
  end if;
  if p_kind = 'question' then
    update public.questions set status = case when p_hidden then 'hidden' else 'visible' end where id = p_id;
  elsif p_kind = 'answer' then
    update public.answers set status = case when p_hidden then 'hidden' else 'visible' end where id = p_id;
  else
    raise exception 'Unknown post kind';
  end if;
  insert into public.audit_log (actor_id, action, target_table, target_id, details)
    values (auth.uid(), case when p_hidden then 'hide_post' else 'show_post' end,
            case when p_kind = 'question' then 'questions' else 'answers' end, p_id::text, '{}'::jsonb);
end;
$$;
revoke execute on function public.set_post_status(text, uuid, boolean) from anon, public;
grant execute on function public.set_post_status(text, uuid, boolean) to authenticated;

notify pgrst, 'reload schema';
