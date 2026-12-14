-- Doctor specialties (Iman, 2026-12-14): "طبيب متخصص" was one bucket for every specialty. Parents ask for
-- باطنة, عظام, جلدية ... by name, so each common specialty gets its own Health category.
-- The old bucket stays for anything else, renamed and sorted after the specialties.
insert into public.trades (slug, name_ar, name_en, icon, sort_order, category) values
  ('med_internal', 'باطنة',               'Internal medicine',          '🩺', 221, 'health'),
  ('med_ortho',    'عظام ومفاصل',         'Orthopedics',                '🦴', 222, 'health'),
  ('med_derma',    'جلدية',               'Dermatology',                '🧴', 223, 'health'),
  ('med_eyes',     'عيون',                'Eye doctor',                 '👁️', 224, 'health'),
  ('med_ent',      'أنف وأذن وحنجرة',     'Ear, nose and throat',       '👂', 225, 'health'),
  ('med_chest',    'صدر وحساسية',         'Chest and allergy',          '🫁', 226, 'health'),
  ('med_cardio',   'قلب',                 'Cardiology',                 '❤️', 227, 'health'),
  ('med_endo',     'غدد وسكر',            'Endocrinology and diabetes', '🩸', 228, 'health'),
  ('med_gyn',      'نسا وتوليد',          'Gynecology and obstetrics',  '🤰', 229, 'health'),
  ('med_neuro',    'مخ وأعصاب',           'Neurology',                  '⚡', 231, 'health'),
  ('med_uro',      'مسالك بولية',         'Urology',                    '💧', 232, 'health'),
  ('med_surgery',  'جراحة',               'Surgery',                    '🏥', 233, 'health')
on conflict (slug) do nothing;

update public.trades set name_ar = 'تخصص آخر', name_en = 'Other specialty', sort_order = 239
 where slug = 'specialist';
