-- Courses and activities sub-categories (Iman, 2026-12-14): "مدرب رياضة" and "موسيقى وفنون" were one bucket each,
-- so a swimming coach showed as "sports coach" and had to say "swimming" in his name. Each common sport and art gets
-- its own category; the old buckets stay for anything else, renamed and sorted after them.
insert into public.trades (slug, name_ar, name_en, icon, sort_order, category) values
  ('art_drawing',      'رسم وأشغال فنية',            'Drawing and crafts',             '🖌️', 331, 'learning'),
  ('art_music',        'موسيقى وآلات',               'Music and instruments',          '🎹', 332, 'learning'),
  ('art_ballet',       'باليه ورقص',                 'Ballet and dance',               '🩰', 333, 'learning'),
  ('art_theatre',      'تمثيل ومسرح',                'Acting and theatre',             '🎭', 334, 'learning'),
  ('sport_swimming',   'سباحة',                      'Swimming',                       '🏊‍♀️', 341, 'learning'),
  ('sport_football',   'كرة قدم',                    'Football',                       '⚽', 342, 'learning'),
  ('sport_racket',     'تنس واسكواش وبادل',          'Tennis, squash and padel',       '🎾', 343, 'learning'),
  ('sport_martial',    'كاراتيه وتايكوندو وكونغ فو', 'Martial arts',                   '🥋', 344, 'learning'),
  ('sport_gymnastics', 'جمباز',                      'Gymnastics',                     '🤸', 345, 'learning'),
  ('sport_ball',       'باسكت وفولي',                'Basketball and volleyball',      '🏀', 346, 'learning'),
  ('sport_horse',      'ركوب خيل',                   'Horse riding',                   '🏇', 347, 'learning')
on conflict (slug) do nothing;

update public.trades set name_ar = 'فنون أخرى', name_en = 'Other arts', sort_order = 339 where slug = 'music_art';
update public.trades set name_ar = 'رياضات أخرى', name_en = 'Other sports', icon = '🏅', sort_order = 349 where slug = 'sports_coach';
