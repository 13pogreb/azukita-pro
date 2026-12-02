-- Скрываем телефон и e-mail из анкет от посторонних.
-- Выполнить один раз: Supabase → SQL Editor → New query → вставить → Run.
-- Скрипт можно запускать повторно.
--
-- Зачем: раньше любой, кто умеет делать запросы к базе напрямую (минуя сайт),
-- мог прочитать поля phone и email у всех видимых анкет. Сайт их не показывал,
-- но сама база отдавала. Теперь эти два поля закрыты для чтения через сайт
-- и открыты только администратору — через функцию admin_profile_contacts.
--
-- ВАЖНО: если в будущем в таблицу profiles добавится новая колонка, её нужно
-- будет добавить в список grant select (...) ниже, иначе сайт не сможет её читать.

-- 1. Читать можно все колонки, кроме phone и email.
revoke select on public.profiles from anon, authenticated;
grant select (
  id, role, full_name, bio, category, location, is_verified, created_at,
  description, price, avatar_url, gallery, is_active, is_top, portfolio_images,
  is_admin, moderation_status, moderation_note, moderated_at
) on public.profiles to anon, authenticated;

-- 2. Администратор получает телефон и e-mail через отдельную функцию.
create or replace function public.admin_profile_contacts(p_ids uuid[])
returns table (id uuid, email text, phone text)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_current_user_admin() then
    raise exception 'Только для администратора';
  end if;
  return query
    select p.id, p.email, p.phone
      from public.profiles p
     where p.id = any(p_ids);
end;
$$;

revoke all on function public.admin_profile_contacts(uuid[]) from public, anon;
grant execute on function public.admin_profile_contacts(uuid[]) to authenticated;

-- Проверка (должна вернуть ошибку «permission denied for table profiles»):
--   set role anon; select phone from public.profiles limit 1; reset role;
