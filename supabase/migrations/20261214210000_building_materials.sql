-- Building materials category, found in the PHNC Finishing Options import (Iman, 2026-12-14). Already applied live with the import.
insert into public.trades (slug, name_ar, name_en, icon, sort_order, category) values
  ('building_materials', 'مواد بناء (رمل وأسمنت)', 'Building materials', '🧱', 185, 'home')
on conflict (slug) do nothing;
