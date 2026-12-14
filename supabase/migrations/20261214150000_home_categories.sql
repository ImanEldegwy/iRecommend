-- Home categories found in the PHNC Finishing Options import (Iman, 2026-12-14). Already applied live with the import.
insert into public.trades (slug, name_ar, name_en, icon, sort_order, category) values
  ('elevators', 'مصاعد',                   'Elevators',                 '🛗', 170, 'home'),
  ('solar',     'طاقة شمسية وسخانات',       'Solar power and heaters',   '☀️', 175, 'home'),
  ('permits',   'تراخيص ورسومات هندسية',     'Permits and drawings',      '📝', 180, 'home')
on conflict (slug) do nothing;
