-- Exhaust fans (شفاطات) category, split out of AC (Iman, 2026-12-14). Already applied live.
insert into public.trades (slug, name_ar, name_en, icon, sort_order, category)
select 'exhaust_fans', 'شفاطات', 'Exhaust fans', '🌀', sort_order + 1, category from public.trades where slug = 'ac'
on conflict (slug) do nothing;

-- Locksmith category renamed in Arabic to smart locks (Iman, 2026-12-14). Already applied live.
update public.trades set name_ar = 'أقفال ذكية (سمارت لوك)' where slug = 'locksmith';

-- Permits category removed (Iman, 2026-12-14): its only provider (Rashad) is in Important numbers now. Already applied live.
update public.workers w set hidden_at = now() from public.worker_trades wt, public.trades t
 where wt.worker_id = w.id and t.id = wt.trade_id and t.slug = 'permits' and w.hidden_at is null;
delete from public.worker_trades wt using public.trades t where t.id = wt.trade_id and t.slug = 'permits';
delete from public.trades where slug = 'permits';
