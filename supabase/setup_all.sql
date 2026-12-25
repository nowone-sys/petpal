-- ============================================================
-- PetPal · Supabase 数据库地基
-- 使用方式：Supabase Dashboard -> SQL Editor，整段执行一次
-- 前置：Authentication -> Providers 中启用 Email
-- ============================================================

create extension if not exists "pgcrypto";

-- ------------------------------------------------------------
-- 1. 用户资料表（注册时自动创建一行）
-- ------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nickname text,
  avatar_url text,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "profiles: owner read" on public.profiles;
create policy "profiles: owner read" on public.profiles
  for select using (auth.uid() = id);

drop policy if exists "profiles: owner insert" on public.profiles;
create policy "profiles: owner insert" on public.profiles
  for insert with check (auth.uid() = id);

drop policy if exists "profiles: owner update" on public.profiles;
create policy "profiles: owner update" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, nickname)
  values (new.id, split_part(coalesce(new.email, ''), '@', 1))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

grant select, insert, update on public.profiles to authenticated;

-- ------------------------------------------------------------
-- 2. 宠物表
-- palette / pattern 由前端照片分析生成：
--   palette: ["#rrggbb", ...]        主色板
--   pattern: [0.12, 0.8, ...]       8x8 明暗斑纹（共 64 个 0~1 数值）
-- ------------------------------------------------------------
create table if not exists public.pets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 24),
  species text not null default 'cat' check (species in ('cat', 'dog', 'bunny')),
  source text not null default 'base' check (source in ('base', 'photo')),
  palette jsonb not null default '[]'::jsonb,
  pattern jsonb not null default '[]'::jsonb,
  photo_url text,
  -- 经验值：决定等级（0 起步，满级 2300；满级后每 500 一颗亲密度星星）
  exp integer not null default 0,
  -- 每日额度：care_date 是计数所属日期，跨天自动归零
  care_date date,
  care_pet integer not null default 0,
  care_feed integer not null default 0,
  last_interaction_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists pets_owner_created_idx
  on public.pets (owner_id, created_at desc);

alter table public.pets enable row level security;

drop policy if exists "pets: owner read" on public.pets;
create policy "pets: owner read" on public.pets
  for select using (auth.uid() = owner_id);

drop policy if exists "pets: owner insert" on public.pets;
create policy "pets: owner insert" on public.pets
  for insert with check (auth.uid() = owner_id);

drop policy if exists "pets: owner update" on public.pets;
create policy "pets: owner update" on public.pets
  for update using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

drop policy if exists "pets: owner delete" on public.pets;
create policy "pets: owner delete" on public.pets
  for delete using (auth.uid() = owner_id);

grant select, insert, update, delete on public.pets to authenticated;

-- ------------------------------------------------------------
-- 3. 陪伴互动记录表（为「陪伴记录 / 互动日历」等功能预留数据层）
-- 仅追加写入，不提供更新；删除宠物时级联清空。
-- type  : 前端自定义动作，如 'pet' 摸摸头 / 'feed' 投喂 / 'play' 玩耍
-- delta : 本次心情值增量
-- ------------------------------------------------------------
create table if not exists public.interactions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  pet_id uuid not null references public.pets (id) on delete cascade,
  type text not null default 'pet',
  delta integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists interactions_owner_created_idx
  on public.interactions (owner_id, created_at desc);
create index if not exists interactions_pet_idx
  on public.interactions (pet_id, created_at desc);

alter table public.interactions enable row level security;

drop policy if exists "interactions: owner read" on public.interactions;
create policy "interactions: owner read" on public.interactions
  for select using (auth.uid() = owner_id);

drop policy if exists "interactions: owner insert" on public.interactions;
create policy "interactions: owner insert" on public.interactions
  for insert with check (auth.uid() = owner_id);

drop policy if exists "interactions: owner delete" on public.interactions;
create policy "interactions: owner delete" on public.interactions
  for delete using (auth.uid() = owner_id);

grant select, insert, delete on public.interactions to authenticated;

-- ------------------------------------------------------------
-- 4. 宠物照片存储桶（公开读取，仅本人可写）
-- ------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('pet-photos', 'pet-photos', true)
on conflict (id) do update set public = true;

drop policy if exists "pet photos: public read" on storage.objects;
create policy "pet photos: public read" on storage.objects
  for select using (bucket_id = 'pet-photos');

drop policy if exists "pet photos: owner upload" on storage.objects;
create policy "pet photos: owner upload" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'pet-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "pet photos: owner update" on storage.objects;
create policy "pet photos: owner update" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'pet-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "pet photos: owner delete" on storage.objects;
create policy "pet photos: owner delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'pet-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- ============================================================
-- 完成。前端 .env 中填入（Publishable key 或 legacy anon key 均可）：
--   VITE_SUPABASE_URL=https://xxxx.supabase.co
--   VITE_SUPABASE_ANON_KEY=sb_publishable_...  （或 eyJhbGciOi... 的 anon key）
-- 重新启动 npm run dev 即可。
-- ============================================================

-- ============================================================
-- 兼容旧库：给已存在的 pets 表补齐等级/每日额度字段（新表已含则自动跳过）
alter table public.pets
  add column if not exists exp integer not null default 0,
  add column if not exists care_date date,
  add column if not exists care_pet integer not null default 0,
  add column if not exists care_feed integer not null default 0;

-- 以下为「一步到位」补充：兼容早期版本的 pets 表（把 happiness 换算成 exp）
-- 全新项目执行本文件不会进到这里；老项目会自动迁移并删除旧字段。
-- 整个文件可重复执行。
-- ============================================================
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'pets' and column_name = 'happiness'
  ) then
    execute 'update public.pets set exp = greatest(0, (coalesce(happiness, 60) - 60) * 5) where exp = 0';
    execute 'alter table public.pets drop column if exists happiness';
  end if;
end
$$;
