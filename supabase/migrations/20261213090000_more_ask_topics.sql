-- More Ask topics for compounds and neighborhoods (Iman, 2026-12-13):
-- sports and tournaments, and a ladies' corner. Pets already existed; it gets a clearer name.

update public.topics set name_ar = 'حيوانات أليفة وبيطري', name_en = 'Pets & vets' where slug = 'pets';

insert into public.topics (slug, name_ar, name_en, icon, sort_order, kinds) values
  ('sports', 'رياضة وبطولات', 'Sports & tournaments', '🏆', 82, '{compound,neighborhood}'),
  ('ladies', 'ركن الستات',     'Ladies'' corner',       '💐', 84, '{compound,neighborhood}')
on conflict (slug) do nothing;

notify pgrst, 'reload schema';
