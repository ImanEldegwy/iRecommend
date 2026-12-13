-- Grades follow the British (IG) stages instead of the Egyptian ones (Iman, 2026-12-13):
-- KG, Years 1-6, Years 7-9, IGCSE (Years 10-11), AS/A Level (Years 12-13).

alter table public.workers drop constraint if exists workers_grade_levels_check;
-- Closest stage for anything already saved.
update public.workers set grade_levels = (
  select coalesce(array_agg(distinct case g
      when 'prep' then 'ks3' when 'secondary' then 'igcse' when 'university' then 'a_level' else g end), '{}')
  from unnest(grade_levels) g)
where grade_levels && array['prep', 'secondary', 'university'];
alter table public.workers add constraint workers_grade_levels_check
  check (grade_levels <@ array['kg', 'primary', 'ks3', 'igcse', 'a_level']);
