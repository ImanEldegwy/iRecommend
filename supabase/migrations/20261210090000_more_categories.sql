-- More recommendation categories (Iman, 2026-12-10): two new groups, beauty and events, and more
-- categories in the existing groups. Safe to run twice.

alter table public.trades drop constraint if exists trades_category_check;
alter table public.trades add constraint trades_category_check
  check (category in ('home', 'health', 'learning', 'shops', 'transport', 'household', 'beauty', 'events'));

insert into public.trades (slug, name_ar, name_en, icon, sort_order, category) values
  -- Home and finishing
  ('handyman',      'فني صيانة عامة',        'Handyman',                 '🧑‍🔧', 125, 'home'),
  ('appliances',    'صيانة أجهزة منزلية',     'Appliance repair',         '🔌', 130, 'home'),
  ('smart_home',    'كاميرات وأنظمة ذكية',    'CCTV and smart home',      '📹', 135, 'home'),
  ('satellite',     'دش وإنترنت',            'Satellite and internet',   '📡', 140, 'home'),
  ('locksmith',     'مفاتيح وكوالين',         'Locksmith',                '🔑', 145, 'home'),
  ('curtains',      'ستائر وتنجيد',           'Curtains and upholstery',  '🛋️', 150, 'home'),
  ('water_filters', 'فلاتر وخزانات مياه',     'Water filters and tanks',  '🚰', 155, 'home'),
  ('pools',         'حمامات سباحة',          'Swimming pools',           '🏊', 160, 'home'),
  ('interior',      'تصميم داخلي',           'Interior design',          '📐', 165, 'home'),
  -- Doctors and health
  ('psychologist',  'طبيب / أخصائي نفسي',     'Psychologist',             '🧠', 275, 'health'),
  ('nutrition',     'أخصائي تغذية',           'Nutritionist',             '🥗', 280, 'health'),
  ('speech',        'تخاطب وتنمية مهارات',    'Speech and skills therapy','🗨️', 285, 'health'),
  ('lab_scans',     'معامل وأشعة',            'Labs and scans',           '🔬', 290, 'health'),
  ('optician',      'نظارات وعدسات',          'Optician',                 '👓', 295, 'health'),
  -- Tutors and learning
  ('coding',        'برمجة وروبوتكس',         'Coding and robotics',      '🤖', 355, 'learning'),
  ('shadow',        'شادو تيتشر',             'Shadow teacher',           '🤝', 360, 'learning'),
  ('activities',    'أنشطة وكورسات للأطفال',  'Kids activities',          '🧩', 365, 'learning'),
  -- Shops and food
  ('greengrocer',   'خضار وفاكهة',            'Fruit and vegetables',     '🍎', 445, 'shops'),
  ('flowers',       'ورد وهدايا',             'Flowers and gifts',        '💐', 450, 'shops'),
  ('tailor',        'ترزي وخياطة',            'Tailor',                   '🧵', 455, 'shops'),
  ('phones',        'موبايلات وإلكترونيات',   'Phones and electronics',   '📱', 460, 'shops'),
  ('pet_shop',      'مستلزمات حيوانات',       'Pet shop',                 '🐕', 465, 'shops'),
  -- Cars and drivers
  ('car_electric',  'كهربائي سيارات',         'Car electrician',          '🔋', 535, 'transport'),
  ('tires',         'كاوتش وبطاريات',         'Tires and batteries',      '🛞', 540, 'transport'),
  ('travel',        'سفر وسياحة',             'Travel agent',             '✈️', 545, 'transport'),
  -- Help at home
  ('elderly_care',  'رعاية كبار السن',        'Elderly care',             '🧓', 645, 'household'),
  ('deep_cleaning', 'تنظيف سجاد وأنتريهات',   'Carpet and sofa cleaning', '🧼', 650, 'household'),
  ('pet_care',      'رعاية وتمشية حيوانات',   'Pet sitting and grooming', '🐾', 655, 'household'),
  -- Beauty and fitness (new group)
  ('salon',         'كوافير وصالون',          'Hair salon',               '💇', 700, 'beauty'),
  ('barber',        'حلاق',                  'Barber',                   '💈', 710, 'beauty'),
  ('makeup',        'ميكب آرتيست',            'Makeup artist',            '💄', 720, 'beauty'),
  ('nails_spa',     'أظافر وسبا',             'Nails and spa',            '💅', 730, 'beauty'),
  ('trainer',       'مدرب شخصي وجيم',         'Personal trainer and gym', '🏋️', 740, 'beauty'),
  -- Events and occasions (new group)
  ('photographer',  'مصور',                  'Photographer',             '📷', 800, 'events'),
  ('catering',      'بوفيه وكاترينج',         'Catering',                 '🍽️', 810, 'events'),
  ('party_planner', 'تنظيم حفلات وديكور',     'Party planning and decor', '🎈', 820, 'events'),
  ('cakes',         'تورت وحلويات مناسبات',   'Party cakes',              '🎂', 830, 'events'),
  ('entertainer',   'ألعاب وترفيه أطفال',     'Kids entertainer',         '🤹', 840, 'events')
on conflict (slug) do nothing;

notify pgrst, 'reload schema';
