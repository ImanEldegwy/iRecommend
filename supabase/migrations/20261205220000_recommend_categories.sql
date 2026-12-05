-- "Workers" becomes "Trusted": recommendations for anyone neighbors rely on, grouped in categories.
-- Existing trades are home and finishing work; new ones cover health, learning, shops, getting around and help at home.

alter table public.trades
  add column category text not null default 'home'
    check (category in ('home', 'health', 'learning', 'shops', 'transport', 'household'));

insert into public.trades (slug, name_ar, name_en, icon, sort_order, category) values
  ('doctor',        'طبيب عام / أسرة',  'Family doctor',         '🩺', 200, 'health'),
  ('pediatrician',  'طبيب أطفال',      'Pediatrician',          '🧸', 210, 'health'),
  ('dentist',       'طبيب أسنان',      'Dentist',               '🦷', 220, 'health'),
  ('specialist',    'طبيب متخصص',      'Specialist doctor',     '👩‍⚕️', 230, 'health'),
  ('physio',        'علاج طبيعي',      'Physiotherapy',         '💆', 240, 'health'),
  ('nursing',       'تمريض منزلي',      'Home nursing',          '💉', 250, 'health'),
  ('pharmacy',      'صيدلية',          'Pharmacy',              '💊', 260, 'health'),
  ('vet',           'طبيب بيطري',      'Vet',                   '🐾', 270, 'health'),
  ('tutor',         'مدرس خصوصي',      'Tutor',                 '📚', 300, 'learning'),
  ('languages',     'لغات',            'Languages',             '🗣️', 310, 'learning'),
  ('quran',         'تحفيظ قرآن',       'Quran teacher',         '📖', 320, 'learning'),
  ('music_art',     'موسيقى وفنون',     'Music and art',         '🎨', 330, 'learning'),
  ('sports_coach',  'مدرب رياضة',      'Sports coach',          '⚽', 340, 'learning'),
  ('nursery',       'حضانة',           'Nursery',               '🧒', 350, 'learning'),
  ('supermarket',   'سوبر ماركت',      'Supermarket',           '🛒', 400, 'shops'),
  ('bakery',        'مخبز وحلويات',     'Bakery and sweets',     '🥐', 410, 'shops'),
  ('butcher',       'جزارة ودواجن',     'Butcher and poultry',   '🥩', 420, 'shops'),
  ('home_food',     'أكل بيتي',        'Home-cooked food',      '🍲', 430, 'shops'),
  ('laundry',       'مغسلة ومكوجي',     'Laundry and ironing',   '👕', 440, 'shops'),
  ('driver',        'سائق',            'Driver',                '🚗', 500, 'transport'),
  ('delivery',      'توصيل',           'Delivery',              '🛵', 510, 'transport'),
  ('mechanic',      'ميكانيكي',        'Car mechanic',          '🔧', 520, 'transport'),
  ('car_wash',      'غسيل سيارات',      'Car wash',              '🧽', 530, 'transport'),
  ('nanny',         'مربية / جليسة أطفال', 'Nanny and babysitter', '🍼', 600, 'household'),
  ('housekeeper',   'عاملة نظافة',      'Housekeeper',           '🧹', 610, 'household'),
  ('cook',          'طباخ',            'Cook',                  '👩‍🍳', 620, 'household'),
  ('pest_control',  'مكافحة حشرات',     'Pest control',          '🪲', 630, 'household'),
  ('movers',        'نقل عفش',         'Movers',                '📦', 640, 'household')
on conflict (slug) do nothing;
