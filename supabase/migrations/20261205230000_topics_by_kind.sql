-- Ask topics depend on the kind of community.
-- Compounds and neighborhoods keep the broad list; schools get school topics only.
-- A future kind (e.g. 'company') gets its own set by listing it in topics.kinds.

alter table public.topics
  add column kinds text[] not null default '{compound,neighborhood}';

-- "Anything else" stays available everywhere, always last.
update public.topics set kinds = '{compound,neighborhood,school}', sort_order = 1000 where slug = 'other';

insert into public.topics (slug, name_ar, name_en, icon, sort_order, kinds) values
  ('school_lessons',   'دراسة وواجبات',        'Lessons & homework',     '📚', 110, '{school}'),
  ('school_tutors',    'مدرسين ودروس',          'Tutors',                 '🧑‍🏫', 120, '{school}'),
  ('school_exams',     'امتحانات ونتايج',       'Exams & results',        '📝', 130, '{school}'),
  ('school_transport', 'باص ومواصلات',          'Bus & carpool',          '🚌', 140, '{school}'),
  ('school_uniform',   'زي وأدوات مدرسية',      'Uniform & supplies',     '🎒', 150, '{school}'),
  ('school_activities','أنشطة ورياضة',          'Activities & sports',    '⚽', 160, '{school}'),
  ('school_trips',     'رحلات وحفلات',          'Trips & events',         '🎈', 170, '{school}'),
  ('school_canteen',   'كانتين وأكل',           'Canteen & lunch',        '🥪', 180, '{school}'),
  ('school_health',    'صحة وعيادة المدرسة',    'Health & school clinic', '🩺', 190, '{school}'),
  ('school_fees',      'مصاريف وإدارة',         'Fees & admin',           '🏫', 200, '{school}');

create index topics_kinds_idx on public.topics using gin (kinds);

-- Questions already posted in school communities move to the nearest school topic.
update public.questions q
set topic_id = (select id from public.topics where slug = case t.slug
    when 'schools'  then 'school_lessons'
    when 'cars'     then 'school_transport'
    when 'shopping' then 'school_uniform'
    when 'health'   then 'school_health'
    when 'food'     then 'school_canteen'
    else 'other' end)
from public.topics t, public.communities c
where t.id = q.topic_id and c.id = q.community_id
  and c.kind = 'school' and not (c.kind = any (t.kinds));

-- A question's topic must fit its community's kind.
create or replace function public.question_topic_fits()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.topic_id is not null and not exists (
    select 1 from public.topics t, public.communities c
    where t.id = new.topic_id and c.id = new.community_id and c.kind = any (t.kinds)
  ) then
    raise exception 'This topic is not available in this community' using errcode = 'P0001';
  end if;
  return new;
end $$;

create trigger questions_topic_fits
  before insert or update of topic_id, community_id on public.questions
  for each row execute function public.question_topic_fits();

notify pgrst, 'reload schema';
