-- ------------------------------------------------------------
-- 002_levels.sql
-- 把「陪伴值 0-100」升级为「经验 + 五个等级 + 每日额度」
-- 在 Supabase 控制台 → SQL Editor 里整段执行一次即可（可重复执行）
-- ------------------------------------------------------------

alter table public.pets
  add column if not exists exp integer not null default 0,
  add column if not exists care_date date,
  add column if not exists care_pet integer not null default 0,
  add column if not exists care_feed integer not null default 0;

-- 旧数据换算：原来 60 是起步值，超出部分按 1:5 折算成经验
update public.pets
set exp = greatest(0, (coalesce(happiness, 60) - 60) * 5)
where exp = 0;

-- 不再使用旧的心情值字段
alter table public.pets drop column if exists happiness;
