-- New sub-categories found in the Ethos parents' group (Iman, 2026-12-14).
insert into public.trades (slug, name_ar, name_en, icon, sort_order, category) values
  ('med_gastro',         'جهاز هضمي ومناظير',       'Gastroenterology and endoscopy', '🔬', 230, 'health'),
  ('med_hand',           'جراحة اليد',              'Hand surgery',                   '✋', 234, 'health'),
  ('ambulance',          'إسعاف خاص',               'Private ambulance',              '🚑', 245, 'health'),
  ('fish',               'أسماك ومأكولات بحرية',    'Fish and seafood',               '🐟', 421, 'shops'),
  ('recycling',          'إعادة تدوير وروبابيكيا',  'Recycling',                      '♻️', 495, 'shops'),
  ('toys',               'لعب أطفال',               'Toy shops',                      '🧸', 496, 'shops'),
  ('driving_instructor', 'تعليم سواقة',             'Driving instructor',             '🚘', 545, 'transport')
on conflict (slug) do nothing;
