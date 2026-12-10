-- Вход и регистрация через Google.
-- Выполнить один раз: Supabase → SQL Editor → New query → вставить → Run.
-- Можно запускать повторно, ничего не сломается.
--
-- Как это работает:
-- 1. Человек нажимает «Войти через Google». Если такого email ещё нет, Supabase создаёт
--    аккаунт. Роль при этом не выбрана, поэтому база создаёт профиль клиента и ставит
--    отметку «нужно выбрать роль» (таблица oauth_onboarding).
-- 2. Сайт видит отметку и показывает экран «Кто вы?»: клиент, специалист (с категориями)
--    или реклама и продвижение.
-- 3. Функция complete_oauth_signup ставит роль и категории в профиль и снимает отметку.
--    Сменить роль второй раз через неё нельзя.
--
-- Заодно: специалисты регистрируются без инвайт-кода. Их анкета, как и раньше, не видна
-- в каталоге, пока её не одобрит администратор.
-- Если человек уже регистрировался по email с тем же адресом, Google просто входит
-- в его старый аккаунт, роль не меняется и экран выбора не показывается.

-- 0. Регистрация по email: специалист больше не нужен инвайт-код
create or replace function public.check_signup_invite()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  wanted_role text := coalesce(new.raw_user_meta_data->>'role', 'client');
begin
  if wanted_role not in ('specialist', 'marketer') then
    wanted_role := 'client';
  end if;

  new.raw_user_meta_data :=
    (coalesce(new.raw_user_meta_data, '{}'::jsonb) - 'invite_code')
    || jsonb_build_object('role', wanted_role);
  return new;
end;
$$;

-- 1. Отметка «нужно выбрать роль»
create table if not exists public.oauth_onboarding (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.oauth_onboarding enable row level security;
revoke all on public.oauth_onboarding from anon;
grant select on public.oauth_onboarding to authenticated;

drop policy if exists "oauth_onboarding: read own" on public.oauth_onboarding;
create policy "oauth_onboarding: read own"
on public.oauth_onboarding for select to authenticated
using (user_id = auth.uid());

-- 2. Новый аккаунт не через email (Google и т.п.) получает отметку и имя из Google
create or replace function public.mark_oauth_signup()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  provider text := coalesce(new.raw_app_meta_data->>'provider', 'email');
  google_name text := nullif(trim(coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', '')), '');
begin
  if provider in ('email', 'phone') then
    return new;
  end if;

  insert into public.oauth_onboarding (user_id) values (new.id)
  on conflict (user_id) do nothing;

  if google_name is not null then
    update public.profiles set full_name = left(google_name, 120)
    where id = new.id and (full_name is null or full_name = '');
  end if;
  return new;
exception when others then
  -- Ошибка здесь не должна мешать входу
  return new;
end;
$$;

-- Имя начинается с «zzz», чтобы сработать после создания профиля (триггеры идут по алфавиту)
drop trigger if exists zzz_mark_oauth_signup on auth.users;
create trigger zzz_mark_oauth_signup
  after insert on auth.users
  for each row execute function public.mark_oauth_signup();

-- 3. Выбор роли после первого входа через Google
create or replace function public.complete_oauth_signup(
  p_role text,
  p_categories text default '',
  p_ref text default ''
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  r text := coalesce(p_role, '');
  cats text;
  ref_id uuid;
begin
  if uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  if not exists (select 1 from public.oauth_onboarding where user_id = uid) then
    raise exception 'ROLE_ALREADY_CHOSEN';
  end if;

  if r not in ('client', 'specialist', 'marketer') then
    raise exception 'INVALID_ROLE';
  end if;

  if r = 'specialist' then
    select string_agg(c, ', ' order by first_pos) into cats
    from (
      select trim(value) as c, min(pos) as first_pos
      from unnest(string_to_array(left(coalesce(p_categories, ''), 4096), ',')) with ordinality as input(value, pos)
      where trim(value) = any(array['Ведущий', 'DJ', 'Фотограф', 'Видеограф', 'Декоратор', 'Артист', 'Кейтеринг', 'Прокат звука', 'Музыкант', 'Вокалист', 'Саксофонист', 'Кавер-группа', 'Церемониймейстер', 'Контент-мейкер', 'Фотобудка', 'Аэросъёмка', 'Координатор', 'Флорист', 'Прокат декора', 'Площадка', 'Аниматор', 'Фокусник', 'Танцевальное шоу', 'Детские праздники', 'Шоу мыльных пузырей', 'Квизы и игры', 'Кондитер', 'Бармен', 'Кальянный кейтеринг', 'Повар', 'Световое оборудование', 'Технический специалист', 'Прокат мебели', 'Трансфер', 'Прокат транспорта', 'Визажист', 'Стилист', 'Парикмахер']::text[])
      group by trim(value)
    ) valid_categories;

    if cats is null then
      raise exception 'NO_CATEGORIES';
    end if;
  end if;

  -- Профиль (на случай, если его почему-то нет) и роль, как при обычной регистрации
  insert into public.profiles (id, email, role, is_active, is_verified)
  select u.id, u.email, 'client', true, true from auth.users u where u.id = uid
  on conflict (id) do nothing;

  update public.profiles
     set role = r,
         is_verified = (r = 'client'),
         category = case when r = 'specialist' then cats else category end
   where id = uid;

  -- Роль и согласие с правилами в данных пользователя, как у регистрации по email
  update auth.users
     set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb)
       || jsonb_build_object('role', r, 'rules_accepted_at', now())
       || case when r = 'specialist' then jsonb_build_object('category', cats) else '{}'::jsonb end
   where id = uid;

  -- Пришёл по ссылке специалиста: становится его «своим клиентом»
  if r = 'client' and coalesce(p_ref, '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    ref_id := p_ref::uuid;
    if ref_id <> uid and exists (select 1 from public.profiles p where p.id = ref_id and p.role = 'specialist') then
      begin
        insert into public.referrals (client_id, specialist_id)
        values (uid, ref_id)
        on conflict (client_id) do nothing;
      exception when others then
        null; -- ошибка со ссылкой не должна мешать регистрации
      end;
    end if;
  end if;

  delete from public.oauth_onboarding where user_id = uid;
  return r;
end;
$$;

revoke all on function public.complete_oauth_signup(text, text, text) from public, anon;
grant execute on function public.complete_oauth_signup(text, text, text) to authenticated;
