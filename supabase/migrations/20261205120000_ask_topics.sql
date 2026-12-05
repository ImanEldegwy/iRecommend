-- Ask about anything: questions get a topic (doctors, schools, shopping...).
-- Topics are shared by every community. A trade is still optional for home and finishing questions.

create table public.topics (
  id serial primary key,
  slug text not null unique,
  name_ar text not null,
  name_en text not null,
  icon text not null,
  sort_order int not null default 100
);

insert into public.topics (slug, name_ar, name_en, icon, sort_order) values
  ('home',     'تشطيب وصيانة',        'Home & finishing',   '🛠️', 10),
  ('health',   'دكاترة وصحة',          'Doctors & health',   '🩺', 20),
  ('schools',  'مدارس وأطفال',         'Schools & kids',     '🎒', 30),
  ('shopping', 'محلات ومستلزمات',      'Shops & supplies',   '🛒', 40),
  ('food',     'أكل ومطاعم',           'Food & restaurants', '🍽️', 50),
  ('cars',     'عربيات',               'Cars',               '🚗', 60),
  ('services', 'خدمات',                'Services',           '🧾', 70),
  ('pets',     'حيوانات أليفة',         'Pets',               '🐾', 80),
  ('other',    'أي حاجة تانية',         'Anything else',      '💬', 90);

alter table public.topics enable row level security;
create policy topics_select on public.topics for select using (auth.uid() is not null);
create policy topics_admin on public.topics for all
  using (public.is_platform_admin()) with check (public.is_platform_admin());
grant select on public.topics to authenticated;

alter table public.questions add column topic_id int references public.topics (id);
update public.questions set topic_id = (select id from public.topics where slug = 'home') where trade_id is not null;
update public.questions set topic_id = (select id from public.topics where slug = 'other') where topic_id is null;
create index questions_topic_idx on public.questions (community_id, topic_id, last_activity_at desc);

notify pgrst, 'reload schema';
