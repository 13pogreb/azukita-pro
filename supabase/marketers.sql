-- Раздел «Продвижение»: третий тип аккаунта «Реклама и продвижение» (role = 'marketer').
-- Это блогеры, таргетологи, SMM-специалисты, агентства трафика и т.п.
-- Анкета, пакеты услуг, модерация и заказ специалистами через обычные заявки и чат.
-- Выполнить один раз: Supabase → SQL Editor → New query → вставить → Run.
-- Скрипт можно запускать повторно. Данные он не удаляет.
--
-- Как это работает:
--  • При регистрации можно выбрать «Реклама и продвижение». Инвайт-код не нужен.
--  • Рекламщик выбирает, кто он (блогер, таргетолог, SMM, агентство…), заполняет анкету
--    (соцсети, сайт, город, тематики, подписчики, скриншот статистики, кейсы) и пакеты с ценами.
--    Анкета уходит на проверку администратору.
--  • После одобрения анкету видят только специалисты (и рестораны, когда появится такой тип
--    аккаунта) в разделе «Продвижение». Клиенты и гости её не видят, в каталоге её нет.
--  • Если одобренная анкета меняется, она снова уходит на проверку и скрывается до одобрения.
--  • Специалист заказывает пакет: создаётся обычная заявка (requests) с пометкой kind = 'marketing'.
--    Дальше всё как с заявками: чат, «Выполнена», отзыв, комиссия 10% в CRM администратора.

begin;

-- ─────────────────────────────────────────────────────────────
-- 1. Роль «marketer» в профилях
-- ─────────────────────────────────────────────────────────────
-- Если в базе есть проверка допустимых ролей, пересоздаём её с ролью marketer.
do $$
declare
  c record;
  roles text;
begin
  for c in
    select conname from pg_constraint
     where conrelid = 'public.profiles'::regclass
       and contype = 'c'
       and pg_get_constraintdef(oid) ilike '%role%'
       and conname <> 'profiles_moderation_status_check'
  loop
    execute format('alter table public.profiles drop constraint %I', c.conname);
    select string_agg(quote_literal(r), ', ') into roles
      from (
        select distinct role as r from public.profiles where role is not null
        union select 'client' union select 'specialist' union select 'marketer'
      ) x;
    execute format('alter table public.profiles add constraint %I check (role in (%s))', c.conname, roles);
  end loop;
end $$;

-- Регистрация: marketer разрешён без инвайт-кода (специалист по-прежнему только с кодом)
create or replace function public.check_signup_invite()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  wanted_role text := coalesce(new.raw_user_meta_data->>'role', 'client');
  code text := coalesce(new.raw_user_meta_data->>'invite_code', '');
begin
  if wanted_role = 'specialist' then
    if not public.verify_specialist_invite(code) then
      raise exception 'INVALID_SPECIALIST_INVITE';
    end if;
  elsif wanted_role <> 'marketer' then
    wanted_role := 'client';
  end if;

  new.raw_user_meta_data :=
    (coalesce(new.raw_user_meta_data, '{}'::jsonb) - 'invite_code')
    || jsonb_build_object('role', wanted_role);
  return new;
end;
$$;

-- ─────────────────────────────────────────────────────────────
-- 2. Анкета рекламщика
-- ─────────────────────────────────────────────────────────────
create table if not exists public.marketer_profiles (
  id uuid primary key references public.profiles(id) on delete cascade,
  kind text not null default 'blogger'
    check (kind in ('blogger', 'targeting', 'smm', 'agency', 'content', 'other')),
  display_name text,
  city text,
  bio text,
  avatar_url text,
  instagram_url text,
  tiktok_url text,
  website_url text,
  topics text[] not null default '{}',
  followers integer,
  stats_image_url text,             -- скриншот статистики аккаунта (для блогеров)
  portfolio_images text[] not null default '{}',  -- кейсы: скриншоты результатов, примеры работ
  moderation_status text not null default 'draft'
    check (moderation_status in ('draft', 'pending', 'approved', 'rejected')),
  moderation_note text,
  moderated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.marketer_profiles enable row level security;
revoke all on public.marketer_profiles from anon;
grant select, insert, update on public.marketer_profiles to authenticated;

-- Кто может видеть рекламщиков: специалисты (и рестораны, когда появится такой тип аккаунта)
create or replace function public.can_see_marketers()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('specialist', 'restaurant'));
$$;
revoke all on function public.can_see_marketers() from public, anon;
grant execute on function public.can_see_marketers() to authenticated;

drop policy if exists "marketer_profiles: read" on public.marketer_profiles;
create policy "marketer_profiles: read"
on public.marketer_profiles for select to authenticated
using (
  id = auth.uid()
  or public.is_current_user_admin()
  or (moderation_status = 'approved' and public.can_see_marketers())
);

drop policy if exists "marketer_profiles: own insert" on public.marketer_profiles;
create policy "marketer_profiles: own insert"
on public.marketer_profiles for insert to authenticated
with check (
  id = auth.uid()
  and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'marketer')
);

drop policy if exists "marketer_profiles: own or admin update" on public.marketer_profiles;
create policy "marketer_profiles: own or admin update"
on public.marketer_profiles for update to authenticated
using (id = auth.uid() or public.is_current_user_admin())
with check (id = auth.uid() or public.is_current_user_admin());

-- Рекламщик сам не меняет статус проверки. Любое изменение анкеты отправляет её на проверку.
create or replace function public.marketer_profiles_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  if current_user not in ('authenticated', 'anon') or public.is_current_user_admin() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.moderation_status := 'pending';
    new.moderation_note := null;
    new.moderated_at := null;
    return new;
  end if;

  new.id := old.id;
  new.created_at := old.created_at;
  new.moderation_status := old.moderation_status;
  new.moderation_note := old.moderation_note;
  new.moderated_at := old.moderated_at;

  if (new.kind, new.display_name, new.city, new.bio, new.avatar_url, new.instagram_url, new.tiktok_url,
      new.website_url, new.topics, new.followers, new.stats_image_url, new.portfolio_images)
     is distinct from
     (old.kind, old.display_name, old.city, old.bio, old.avatar_url, old.instagram_url, old.tiktok_url,
      old.website_url, old.topics, old.followers, old.stats_image_url, old.portfolio_images) then
    new.moderation_status := 'pending';
    new.moderation_note := null;
  end if;
  return new;
end $$;

drop trigger if exists marketer_profiles_guard on public.marketer_profiles;
create trigger marketer_profiles_guard
  before insert or update on public.marketer_profiles
  for each row execute function public.marketer_profiles_guard();

-- ─────────────────────────────────────────────────────────────
-- 3. Пакеты услуг рекламщика (сторис, рилс, настройка таргета, ведение аккаунта…)
-- ─────────────────────────────────────────────────────────────
create table if not exists public.marketer_packages (
  id uuid primary key default gen_random_uuid(),
  marketer_id uuid not null references public.marketer_profiles(id) on delete cascade,
  title text not null,
  price numeric(12, 2) not null check (price >= 0),
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists marketer_packages_marketer_idx on public.marketer_packages (marketer_id);

alter table public.marketer_packages enable row level security;
revoke all on public.marketer_packages from anon;
grant select, insert, update, delete on public.marketer_packages to authenticated;

drop policy if exists "marketer_packages: read" on public.marketer_packages;
create policy "marketer_packages: read"
on public.marketer_packages for select to authenticated
using (
  marketer_id = auth.uid()
  or public.is_current_user_admin()
  or (
    is_active
    and public.can_see_marketers()
    and exists (
      select 1 from public.marketer_profiles b
       where b.id = marketer_packages.marketer_id and b.moderation_status = 'approved'
    )
  )
);

drop policy if exists "marketer_packages: own write" on public.marketer_packages;
create policy "marketer_packages: own write"
on public.marketer_packages for all to authenticated
using (marketer_id = auth.uid() or public.is_current_user_admin())
with check (marketer_id = auth.uid() or public.is_current_user_admin());

-- ─────────────────────────────────────────────────────────────
-- 4. Решение администратора: одобрить или отклонить анкету
-- ─────────────────────────────────────────────────────────────
create or replace function public.admin_moderate_marketer(p_id uuid, p_approve boolean, p_note text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_current_user_admin() then
    raise exception 'FORBIDDEN';
  end if;
  update public.marketer_profiles
     set moderation_status = case when p_approve then 'approved' else 'rejected' end,
         moderation_note   = case when p_approve then null else nullif(trim(p_note), '') end,
         moderated_at      = now()
   where id = p_id;
end $$;

revoke all on function public.admin_moderate_marketer(uuid, boolean, text) from public, anon;
grant execute on function public.admin_moderate_marketer(uuid, boolean, text) to authenticated;

-- ─────────────────────────────────────────────────────────────
-- 5. Заказ: обычная заявка с пометкой kind = 'marketing'
-- ─────────────────────────────────────────────────────────────
alter table public.requests
  add column if not exists kind text not null default 'service';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'requests_kind_check') then
    alter table public.requests
      add constraint requests_kind_check check (kind in ('service', 'marketing'));
  end if;
end $$;

-- Заявку рекламщику может отправить только специалист (ресторан) и только одобренному.
-- Такая заявка всегда помечается kind = 'marketing', обычному специалисту — 'service'.
-- security invoker специально: нужно видеть, кто реально делает запрос
create or replace function public.requests_marketing_guard()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  target_role text;
begin
  select role into target_role from public.profiles where id = new.specialist_id;

  if target_role = 'marketer' then
    new.kind := 'marketing';
    if current_user in ('authenticated', 'anon') and not public.is_current_user_admin() then
      if not public.can_see_marketers() then
        raise exception 'MARKETING_ORDERS_ONLY_FOR_SPECIALISTS';
      end if;
      if not exists (select 1 from public.marketer_profiles b
                      where b.id = new.specialist_id and b.moderation_status = 'approved') then
        raise exception 'MARKETER_NOT_APPROVED';
      end if;
    end if;
  else
    new.kind := 'service';
  end if;
  return new;
end $$;

drop trigger if exists requests_marketing_guard on public.requests;
create trigger requests_marketing_guard
  before insert on public.requests
  for each row execute function public.requests_marketing_guard();

commit;
