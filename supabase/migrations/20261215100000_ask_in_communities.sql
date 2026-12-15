-- Ask from My communities (the home page): one question, posted in each community the member ticks.
--
-- Each community gets its own copy (its own answers, notifications and moderation), like sharing a post.
-- Only communities where the caller is a verified member of an active community; at most 5 at a time.
-- Topics differ by community kind (schools have school topics): the chosen topic is used where it is
-- offered, and 'other' elsewhere. The daily limit (10 questions a day) counts every copy.

create or replace function public.ask_in_communities(
  p_title text, p_body text, p_topic_slug text, p_communities uuid[]
)
returns table (community_id uuid, question_id uuid)
language plpgsql security definer set search_path = public as $$
declare
  v_cid uuid;
  v_kind text;
  v_topic int;
  v_qid uuid;
  v_title text := trim(coalesce(p_title, ''));
  v_body text := nullif(trim(coalesce(p_body, '')), '');
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  if char_length(v_title) < 5 then
    raise exception 'Question is too short' using errcode = 'P0001';
  end if;
  if coalesce(cardinality(p_communities), 0) = 0 or cardinality(p_communities) > 5 then
    raise exception 'Pick between 1 and 5 communities' using errcode = 'P0001';
  end if;

  for v_cid in select distinct x from unnest(p_communities) x loop
    if v_cid not in (select public.my_verified_communities()) then
      raise exception 'Not a member of this community' using errcode = 'P0001';
    end if;
    select c.kind into v_kind from public.communities c where c.id = v_cid;
    select t.id into v_topic from public.topics t
      where t.slug = coalesce(nullif(p_topic_slug, ''), 'other') and v_kind = any (t.kinds);
    if v_topic is null then
      select t.id into v_topic from public.topics t where t.slug = 'other' and v_kind = any (t.kinds);
    end if;

    insert into public.questions (author_id, community_id, title, body, topic_id, status)
    values (auth.uid(), v_cid, left(v_title, 200), left(v_body, 4000), v_topic, 'visible')
    returning id into v_qid;

    community_id := v_cid;
    question_id := v_qid;
    return next;
  end loop;
end;
$$;

revoke execute on function public.ask_in_communities(text, text, text, uuid[]) from anon, public;
grant execute on function public.ask_in_communities(text, text, text, uuid[]) to authenticated;

notify pgrst, 'reload schema';

-- The caller's own recent questions in all their communities, for "My questions" on the home page.
-- The same question asked in several communities comes back once per community; the app groups them.
create or replace function public.my_questions(p_limit int default 30)
returns table (id uuid, community_id uuid, community_name text, title text, created_at timestamptz,
               last_activity_at timestamptz, answers int, new_answers int, solved boolean)
language sql stable security definer set search_path = public as $$
  select q.id, q.community_id, c.name, q.title, q.created_at, q.last_activity_at,
         (select count(*) from public.answers a where a.question_id = q.id and a.status = 'visible')::int,
         -- Answers the asker hasn't opened yet (their unread notifications for this question).
         (select count(*) from public.notifications n
           where n.user_id = auth.uid() and n.question_id = q.id and n.read_at is null)::int,
         q.best_answer_id is not null
  from public.questions q
  join public.communities c on c.id = q.community_id
  where q.author_id = auth.uid() and q.status = 'visible'
    and q.community_id in (select public.my_verified_communities())
  order by q.last_activity_at desc
  limit least(greatest(coalesce(p_limit, 30), 1), 60);
$$;

revoke execute on function public.my_questions(int) from anon, public;
grant execute on function public.my_questions(int) to authenticated;

notify pgrst, 'reload schema';
