-- Subject teachers (Iman, 2026-12-13): a new recommendation group "Subject teachers" with one category
-- per subject, and, on each recommendation, the grades and school systems the teacher covers.

alter table public.trades drop constraint if exists trades_category_check;
alter table public.trades add constraint trades_category_check
  check (category in ('home', 'health', 'learning', 'teachers', 'shops', 'transport', 'household', 'beauty', 'events'));

-- The general tutor moves into the new group with a clearer name.
update public.trades set category = 'teachers', name_ar = 'مدرس تأسيس وكل المواد',
  name_en = 'Foundation and all subjects', sort_order = 400 where slug = 'tutor';

insert into public.trades (slug, name_ar, name_en, icon, sort_order, category) values
  ('teach_math',      'مدرس رياضيات',             'Math teacher',                  '➗', 405, 'teachers'),
  ('teach_arabic',    'مدرس لغة عربية',           'Arabic teacher',                '📝', 410, 'teachers'),
  ('teach_english',   'مدرس إنجليزي',             'English teacher',               '🔠', 415, 'teachers'),
  ('teach_french',    'مدرس فرنساوي',             'French teacher',                '🇫🇷', 420, 'teachers'),
  ('teach_german',    'مدرس ألماني',              'German teacher',                '🇩🇪', 425, 'teachers'),
  ('teach_science',   'مدرس علوم',                'Science teacher',               '🔬', 430, 'teachers'),
  ('teach_physics',   'مدرس فيزياء',              'Physics teacher',               '⚛️', 435, 'teachers'),
  ('teach_chemistry', 'مدرس كيمياء',              'Chemistry teacher',             '🧪', 440, 'teachers'),
  ('teach_biology',   'مدرس أحياء',               'Biology teacher',               '🧬', 445, 'teachers'),
  ('teach_social',    'مدرس دراسات اجتماعية',     'Social studies teacher',        '🌍', 450, 'teachers'),
  ('teach_ict',       'مدرس كمبيوتر و ICT',       'Computer and ICT teacher',      '💻', 455, 'teachers'),
  ('teach_business',  'مدرس محاسبة وبيزنس',       'Accounting and business teacher','📊', 460, 'teachers'),
  ('teach_testprep',  'تحضير SAT و EST و IELTS',  'SAT, EST and IELTS prep',       '🎯', 465, 'teachers')
on conflict (slug) do nothing;

-- Grades and school systems a teacher covers. Both optional; any member can see them.
alter table public.workers add column if not exists grade_levels text[] not null default '{}';
alter table public.workers add column if not exists curricula text[] not null default '{}';
alter table public.workers drop constraint if exists workers_grade_levels_check;
alter table public.workers add constraint workers_grade_levels_check
  check (grade_levels <@ array['kg', 'primary', 'prep', 'secondary', 'university']);
alter table public.workers drop constraint if exists workers_curricula_check;
alter table public.workers add constraint workers_curricula_check
  check (curricula <@ array['national', 'british', 'american', 'ib', 'french', 'german']);
create index if not exists workers_grade_levels_idx on public.workers using gin (grade_levels);

-- The person who added it, anyone who reviewed it, or a leader sets the grades and school systems.
create or replace function public.set_worker_levels(p_worker_id uuid, p_levels text[], p_curricula text[])
returns void language plpgsql security definer set search_path = public as $$
declare
  v_cid uuid := public.current_community();
  v_old public.workers;
  v_levels text[] := (select coalesce(array_agg(distinct x), '{}') from unnest(coalesce(p_levels, '{}')) x);
  v_curricula text[] := (select coalesce(array_agg(distinct x), '{}') from unnest(coalesce(p_curricula, '{}')) x);
begin
  select * into v_old from public.workers where id = p_worker_id and community_id = v_cid and merged_into is null;
  if v_old.id is null then
    raise exception 'Recommendation not found';
  end if;
  if not (public.is_admin() or (public.is_verified() and (
      v_old.created_by = auth.uid()
      or exists (select 1 from public.reviews r where r.worker_id = p_worker_id and r.author_id = auth.uid())))) then
    raise exception 'Only the person who added it, a reviewer or a leader can change it';
  end if;
  if v_old.grade_levels is not distinct from v_levels and v_old.curricula is not distinct from v_curricula then
    return;
  end if;
  update public.workers set grade_levels = v_levels, curricula = v_curricula where id = p_worker_id;
  insert into public.audit_log (actor_id, action, target_table, target_id, community_id, details)
    values (auth.uid(), 'set_worker_levels', 'workers', p_worker_id::text, v_cid,
            jsonb_build_object('from', jsonb_build_object('levels', v_old.grade_levels, 'curricula', v_old.curricula),
                               'to', jsonb_build_object('levels', v_levels, 'curricula', v_curricula)));
end;
$$;

revoke execute on function public.set_worker_levels(uuid, text[], text[]) from anon, public;
grant execute on function public.set_worker_levels(uuid, text[], text[]) to authenticated;

notify pgrst, 'reload schema';
