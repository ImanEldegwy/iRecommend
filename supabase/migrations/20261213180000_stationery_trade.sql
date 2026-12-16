-- New Trusted category for bookshops and school supplies (Iman, 2026-12-13, IKC WhatsApp import).
-- Already applied live with the IKC import; safe to run again.
insert into public.trades (slug, name_ar, name_en, icon, sort_order, category)
  values ('stationery', 'مكتبة وأدوات مدرسية', 'Bookshop and stationery', '✏️', 470, 'shops')
  on conflict (slug) do nothing;
