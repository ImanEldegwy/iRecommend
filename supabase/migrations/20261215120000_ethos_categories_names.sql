-- Ethos import (Iman, 2026-12-15): clearer category names, three new categories, and reviews may leave the price
-- level empty (imported group comments say nothing about price).
begin;
alter table public.reviews alter column price_level drop not null;

-- Categories added live on 2026-12-14 for the Ethos sheet (also in PR #71), plus three new ones.
insert into public.trades (slug, name_ar, name_en, icon, sort_order, category) values
  ('med_gastro',         'جهاز هضمي ومناظير',       'Gastroenterology and endoscopy', '🔬', 230, 'health'),
  ('med_hand',           'جراحة اليد',              'Hand surgery',                   '✋', 234, 'health'),
  ('ambulance',          'إسعاف خاص',               'Private ambulance',              '🚑', 245, 'health'),
  ('fish',               'أسماك ومأكولات بحرية',    'Fish and seafood',               '🐟', 421, 'shops'),
  ('recycling',          'إعادة تدوير وروبابيكيا',  'Recycling',                      '♻️', 495, 'shops'),
  ('toys',               'لعب أطفال',               'Toy shops',                      '🧸', 496, 'shops'),
  ('driving_instructor', 'تعليم سواقة',             'Driving instructor',             '🚘', 545, 'transport'),
  ('upholstery',         'تنجيد وتجديد أنتريهات',   'Upholstery',                     '🛋️', 151, 'home'),
  ('finishing',          'تشطيبات ومقاولات',        'Finishing contractors',          '🏗️', 166, 'home'),
  ('school_transport',   'توصيل مدارس وباصات',      'School runs and buses',          '🚌', 505, 'transport')
on conflict (slug) do nothing;

-- Clearer names (Iman approved the list in the Ethos review sheet).
update public.trades t set name_ar = v.ar, name_en = v.en from (values
  ('painting', 'نقاشة ودهانات', 'Painting and decorating'),
  ('tiling', 'سيراميك وبورسلين ورخام', 'Tiles, porcelain and marble'),
  ('aluminum', 'ألوميتال وزجاج وسلك', 'Aluminum windows, glass and mesh'),
  ('ironwork', 'حدادة وأبواب حديد', 'Metalwork and iron doors'),
  ('kitchens', 'مطابخ ودواليب', 'Kitchens and wardrobes'),
  ('landscaping', 'تنسيق حدائق وجنايني', 'Gardening and landscaping'),
  ('handyman', 'فني صيانة عامة (كل حاجة في البيت)', 'Handyman'),
  ('appliances', 'صيانة أجهزة منزلية (غسالات، تلاجات، بوتاجازات)', 'Home appliance repair'),
  ('locksmith', 'أقفال ومفاتيح وسمارت لوك', 'Locks, keys and smart locks'),
  ('curtains', 'ستائر', 'Curtains and blinds'),
  ('interior', 'تصميم داخلي وديكور', 'Interior design'),
  ('doctor', 'طب عام وطب أسرة', 'General practice and family medicine'),
  ('pediatrician', 'أطفال وحديثي الولادة', 'Pediatrics and newborns'),
  ('dentist', 'أسنان', 'Dentistry'),
  ('med_eyes', 'عيون (رمد)', 'Ophthalmology (eyes)'),
  ('med_cardio', 'قلب وأوعية دموية', 'Cardiology and vascular'),
  ('med_gyn', 'نساء وتوليد', 'Obstetrics and gynecology'),
  ('med_gastro', 'جهاز هضمي وكبد ومناظير', 'Gastroenterology, liver and endoscopy'),
  ('med_surgery', 'جراحة عامة', 'General surgery'),
  ('physio', 'علاج طبيعي وتأهيل', 'Physiotherapy and rehab'),
  ('psychologist', 'طب نفسي وعلاج نفسي', 'Psychiatry and therapy'),
  ('nutrition', 'تغذية علاجية', 'Clinical nutrition'),
  ('lab_scans', 'معامل تحاليل وأشعة', 'Labs and radiology'),
  ('teach_business', 'مدرس بيزنس ومحاسبة', 'Business and accounting teacher'),
  ('languages', 'كورسات لغات', 'Language courses'),
  ('quran', 'تحفيظ قرآن وتجويد', 'Quran and tajweed'),
  ('home_food', 'أكل بيتي ومفرزات', 'Home-cooked and frozen meals'),
  ('laundry', 'دراي كلين ومكوجي', 'Dry cleaning and ironing'),
  ('phones', 'موبايلات ولابتوب (بيع وصيانة)', 'Phones and laptops (sales and repair)'),
  ('driver', 'سواق خاص', 'Private driver'),
  ('delivery', 'دليفري وتوصيل طلبات', 'Delivery and couriers'),
  ('housekeeper', 'مساعدة منزلية ومكاتب عمالة', 'Housekeepers and staffing offices'),
  ('cook', 'طباخة / شيف في البيت', 'Home cook (comes to you)'),
  ('movers', 'نقل عفش', 'Furniture movers'),
  ('deep_cleaning', 'تنظيف سجاد وأنتريهات وتنظيف شامل', 'Carpet, sofa and deep cleaning'),
  ('salon', 'كوافير حريمي', 'Ladies'' hair salon')
) as v(slug, ar, en) where t.slug = v.slug;

notify pgrst, 'reload schema';
commit;
