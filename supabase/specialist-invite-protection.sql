-- Защита регистрации специалистов по инвайт-коду и защита служебных полей профиля.
-- Выполнить один раз: Supabase → SQL Editor → New query → вставить → Run.
-- Порядок: сначала выкатить новую версию сайта (страница /auth), потом выполнить этот скрипт.

-- 1. Проверка кода при регистрации — на сервере.
--    Сайт передаёт role и invite_code в данных регистрации (signUp options.data).
--    Если выбран специалист, а код неверный — регистрация отклоняется.
--    Сам код из данных пользователя удаляется, чтобы нигде не хранился.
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
  else
    wanted_role := 'client';
  end if;

  new.raw_user_meta_data :=
    (coalesce(new.raw_user_meta_data, '{}'::jsonb) - 'invite_code')
    || jsonb_build_object('role', wanted_role);
  return new;
end;
$$;

drop trigger if exists check_signup_invite on auth.users;
create trigger check_signup_invite
  before insert on auth.users
  for each row execute function public.check_signup_invite();

-- 2. Профиль создаётся автоматически базой (а не браузером), с уже проверенной ролью.
create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  r text := coalesce(new.raw_user_meta_data->>'role', 'client');
begin
  insert into public.profiles (id, email, role, is_active, is_verified)
  values (new.id, new.email, r, true, r = 'client')
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists create_profile_for_new_user on auth.users;
create trigger create_profile_for_new_user
  after insert on auth.users
  for each row execute function public.create_profile_for_new_user();

-- 3. Пользователи больше не создают профиль сами (иначе можно вписать себе любую роль).
drop policy if exists "Users can insert own profile" on public.profiles;
drop policy if exists "Users can insert their own profile" on public.profiles;

-- 4. Обычный пользователь может менять свой профиль (имя, фото, цена, описание…),
--    но не служебные поля: роль, админ, проверка, топ, активность.
--    Администратор (is_admin) может менять всё, как и раньше.
create or replace function public.protect_profile_privileged_columns()
returns trigger
language plpgsql
-- security invoker специально: нужно видеть, кто реально делает запрос
set search_path = public
as $$
begin
  if current_user in ('authenticated', 'anon') and not public.is_current_user_admin() then
    new.id          := old.id;
    new.role        := old.role;
    new.is_admin    := old.is_admin;
    new.is_verified := old.is_verified;
    new.is_top      := old.is_top;
    new.is_active   := old.is_active;
  end if;
  return new;
end;
$$;

drop trigger if exists protect_profile_privileged_columns on public.profiles;
create trigger protect_profile_privileged_columns
  before update on public.profiles
  for each row execute function public.protect_profile_privileged_columns();
