-- Предмодерация анкет специалистов и их пакетов услуг.
-- Выполнить один раз: Supabase → SQL Editor → New query → вставить → Run.
-- Скрипт можно запускать повторно.
--
-- Как это работает:
--  • Новый специалист заполняет анкету → она получает статус «на проверке» и на сайте не видна,
--    пока администратор её не одобрит.
--  • Если уже одобренный специалист меняет анкету (текст, цену, фото…), изменения откладываются
--    в отдельную таблицу. На сайте остаётся прежняя (одобренная) версия, пока администратор
--    не одобрит изменения. Если отклонить — изменения просто удаляются.
--  • Новые пакеты услуг тоже не видны, пока их не одобрят.
--  • Всё это проверяет сама база, поэтому обойти через «хитрые» запросы нельзя.

-- 1. Статус модерации анкеты.
--    draft    — анкета ещё не заполнена
--    pending  — ждёт проверки
--    approved — одобрена, видна на сайте
--    rejected — отклонена (причина в moderation_note)
alter table public.profiles
  add column if not exists moderation_status text not null default 'draft',
  add column if not exists moderation_note text,
  add column if not exists moderated_at timestamptz;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_moderation_status_check') then
    alter table public.profiles
      add constraint profiles_moderation_status_check
      check (moderation_status in ('draft', 'pending', 'approved', 'rejected'));
    -- Все, кто уже есть на сайте, считаются одобренными (только при первом запуске)
    update public.profiles set moderation_status = 'approved', moderated_at = now();
  end if;
end $$;

-- 2. Отложенные изменения уже одобренных анкет.
create table if not exists public.profile_pending_changes (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  changes jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.profile_pending_changes enable row level security;
revoke all on public.profile_pending_changes from anon;
grant select, insert, update, delete on public.profile_pending_changes to authenticated;

drop policy if exists "pending changes: own and admin read" on public.profile_pending_changes;
create policy "pending changes: own and admin read"
on public.profile_pending_changes for select to authenticated
using (profile_id = auth.uid() or public.is_current_user_admin());

drop policy if exists "pending changes: own write" on public.profile_pending_changes;
create policy "pending changes: own write"
on public.profile_pending_changes for all to authenticated
using (profile_id = auth.uid())
with check (profile_id = auth.uid());

drop policy if exists "pending changes: admin delete" on public.profile_pending_changes;
create policy "pending changes: admin delete"
on public.profile_pending_changes for delete to authenticated
using (public.is_current_user_admin());

-- 3. Служебные поля модерации пользователь сам менять не может (только администратор).
create or replace function public.protect_profile_privileged_columns()
returns trigger
language plpgsql
-- security invoker специально: нужно видеть, кто реально делает запрос
set search_path = public
as $$
begin
  if current_user in ('authenticated', 'anon') and not public.is_current_user_admin() then
    new.id                := old.id;
    new.role              := old.role;
    new.is_admin          := old.is_admin;
    new.is_verified       := old.is_verified;
    new.is_top            := old.is_top;
    new.is_active         := old.is_active;
    new.moderation_status := old.moderation_status;
    new.moderation_note   := old.moderation_note;
    new.moderated_at      := old.moderated_at;
  end if;
  return new;
end;
$$;

-- 4. Когда специалист меняет анкету — отправляем на проверку.
--    (Срабатывает после protect_profile_privileged_columns: триггеры идут по алфавиту.)
create or replace function public.send_profile_changes_to_moderation()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  content_cols text[] := array['full_name', 'category', 'price', 'description', 'bio',
                               'avatar_url', 'gallery', 'portfolio_images', 'phone', 'location'];
  diff jsonb;
begin
  -- Администратор и сервер меняют что угодно напрямую
  if current_user not in ('authenticated', 'anon') or public.is_current_user_admin() then
    return new;
  end if;
  if new.role is distinct from 'specialist' then
    return new;
  end if;

  select coalesce(jsonb_object_agg(n.key, n.value), '{}'::jsonb)
    into diff
    from jsonb_each(to_jsonb(new)) n
   where n.key = any(content_cols)
     and n.value is distinct from (to_jsonb(old) -> n.key);

  if diff = '{}'::jsonb then
    return new;
  end if;

  if old.moderation_status = 'approved' then
    -- Анкета уже на сайте: изменения откладываем, на сайте остаётся одобренная версия
    insert into public.profile_pending_changes (profile_id, changes, updated_at)
    values (new.id, diff, now())
    on conflict (profile_id) do update
      set changes = public.profile_pending_changes.changes || excluded.changes,
          updated_at = now();

    new.full_name        := old.full_name;
    new.category         := old.category;
    new.price            := old.price;
    new.description      := old.description;
    new.bio              := old.bio;
    new.avatar_url       := old.avatar_url;
    new.gallery          := old.gallery;
    new.portfolio_images := old.portfolio_images;
    new.phone            := old.phone;
    new.location         := old.location;
    new.moderation_note  := null;
  elsif coalesce(trim(new.full_name), '') <> '' then
    -- Новая или отклонённая анкета: сохраняем и ставим в очередь на проверку
    new.moderation_status := 'pending';
    new.moderation_note   := null;
  end if;

  return new;
end;
$$;

drop trigger if exists send_profile_changes_to_moderation on public.profiles;
create trigger send_profile_changes_to_moderation
  before update on public.profiles
  for each row execute function public.send_profile_changes_to_moderation();

-- 5. Кто что видит: чужие анкеты специалистов видны, только если они одобрены.
--    Свою анкету специалист видит всегда, администратор — все.
drop policy if exists "Profiles are viewable by everyone" on public.profiles;
drop policy if exists "Public profiles are viewable by everyone" on public.profiles;
drop policy if exists "profiles: approved public, own and admin read" on public.profiles;
create policy "profiles: approved public, own and admin read"
on public.profiles for select
using (
  role is distinct from 'specialist'
  or moderation_status = 'approved'
  or id = auth.uid()
  or public.is_current_user_admin()
);

-- 6. Решение администратора по анкете: одобрить или отклонить (с причиной).
create or replace function public.admin_moderate_profile(p_id uuid, p_approve boolean, p_note text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  ch jsonb;
  r public.profiles%rowtype;
begin
  if not public.is_current_user_admin() then
    raise exception 'FORBIDDEN';
  end if;

  select changes into ch from public.profile_pending_changes where profile_id = p_id;

  if p_approve then
    if ch is not null then
      select * into r from public.profiles where id = p_id;
      r := jsonb_populate_record(r, ch);
      -- Применяем только поля анкеты, служебные поля из ch игнорируются
      update public.profiles set
        full_name        = r.full_name,
        category         = r.category,
        price            = r.price,
        description      = r.description,
        bio              = r.bio,
        avatar_url       = r.avatar_url,
        gallery          = r.gallery,
        portfolio_images = r.portfolio_images,
        phone            = r.phone,
        location         = r.location
      where id = p_id;
      delete from public.profile_pending_changes where profile_id = p_id;
    end if;
    update public.profiles
       set moderation_status = 'approved', moderation_note = null, moderated_at = now()
     where id = p_id;
  else
    if ch is not null then
      -- Отклоняем только изменения: на сайте остаётся прежняя одобренная анкета
      delete from public.profile_pending_changes where profile_id = p_id;
      update public.profiles
         set moderation_note = nullif(trim(p_note), ''), moderated_at = now()
       where id = p_id;
    else
      update public.profiles
         set moderation_status = 'rejected', moderation_note = nullif(trim(p_note), ''), moderated_at = now()
       where id = p_id;
    end if;
  end if;
end;
$$;

revoke all on function public.admin_moderate_profile(uuid, boolean, text) from public, anon;
grant execute on function public.admin_moderate_profile(uuid, boolean, text) to authenticated;

-- 7. Пакеты услуг: новые и изменённые тоже ждут проверки.
alter table public.services
  add column if not exists moderation_status text not null default 'pending',
  add column if not exists moderation_note text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'services_moderation_status_check') then
    alter table public.services
      add constraint services_moderation_status_check
      check (moderation_status in ('pending', 'approved', 'rejected'));
    update public.services set moderation_status = 'approved';
  end if;
end $$;

create or replace function public.send_service_to_moderation()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user not in ('authenticated', 'anon') or public.is_current_user_admin() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.moderation_status := 'pending';
    new.moderation_note   := null;
  else
    new.moderation_status := old.moderation_status;
    new.moderation_note   := old.moderation_note;
    if (new.title, new.category, new.city, new.price_label, new.description, new.images)
       is distinct from
       (old.title, old.category, old.city, old.price_label, old.description, old.images) then
      new.moderation_status := 'pending';
      new.moderation_note   := null;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists send_service_to_moderation on public.services;
create trigger send_service_to_moderation
  before insert or update on public.services
  for each row execute function public.send_service_to_moderation();

drop policy if exists "Active services are viewable by everyone" on public.services;
drop policy if exists "services: approved public, own and admin read" on public.services;
create policy "services: approved public, own and admin read"
on public.services for select
using (
  (is_active = true and moderation_status = 'approved')
  or auth.uid() = specialist_id
  or public.is_current_user_admin()
);

drop policy if exists "services: admin manage" on public.services;
create policy "services: admin manage"
on public.services for all to authenticated
using (public.is_current_user_admin())
with check (public.is_current_user_admin());

create or replace function public.admin_moderate_service(p_id uuid, p_approve boolean, p_note text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_current_user_admin() then
    raise exception 'FORBIDDEN';
  end if;
  update public.services
     set moderation_status = case when p_approve then 'approved' else 'rejected' end,
         moderation_note   = case when p_approve then null else nullif(trim(p_note), '') end
   where id = p_id;
end;
$$;

revoke all on function public.admin_moderate_service(uuid, boolean, text) from public, anon;
grant execute on function public.admin_moderate_service(uuid, boolean, text) to authenticated;
