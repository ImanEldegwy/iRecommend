-- Exhaust fans (شفاطات) category, split out of AC (Iman, 2026-12-14). Already applied live.
insert into public.trades (slug, name_ar, name_en, icon, sort_order, category)
select 'exhaust_fans', 'شفاطات', 'Exhaust fans', '🌀', sort_order + 1, category from public.trades where slug = 'ac'
on conflict (slug) do nothing;

-- Locksmith category renamed in Arabic to smart locks (Iman, 2026-12-14). Already applied live.
update public.trades set name_ar = 'أقفال ذكية (سمارت لوك)' where slug = 'locksmith';
