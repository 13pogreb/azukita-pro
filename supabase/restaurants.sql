-- Раздел «Рестораны»: страница ресторана, меню, QR-коды на столы, вызов официанта и счёта
-- в Telegram, рейтинг и отзывы, афиша событий и заявки на банкет.
--
-- Выполнить один раз ДО слияния: Supabase → SQL Editor → New query → вставить → Run.
-- Скрипт можно запускать повторно.
--
-- Как это устроено:
--  • Ресторан создаёт только администратор (в /admin/restaurants) и отправляет владельцу ссылку-приглашение.
--    Владелец входит на сайт (обычная регистрация клиента) и открывает ссылку — ресторан привязывается к нему.
--  • Владелец сам правит информацию, фото, меню, афишу, число столов.
--  • Секретные коды столов (из QR) и Telegram-группы видят только владелец и администратор.
--    Вызов официанта идёт через сервер сайта, который сам проверяет код стола и паузу 2 минуты.

-- 0. Проверка администратора. Функция уже есть на сайте (её используют ProKonkurs и CRM);
--    создаём её только если её почему-то нет, существующую не трогаем.
do $$
begin
  if not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'is_current_user_admin'
  ) then
    execute $f$
      create function public.is_current_user_admin() returns boolean
      language sql stable security definer set search_path = public
      as $b$ select coalesce((select is_admin from public.profiles where id = auth.uid()), false) $b$
    $f$;
    grant execute on function public.is_current_user_admin() to anon, authenticated;
  end if;
end $$;

-- 1. Рестораны -----------------------------------------------------------------
create table if not exists public.restaurants (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$'),
  name text not null check (char_length(trim(name)) between 1 and 80),
  owner_id uuid references auth.users(id) on delete set null,
  cuisine text,
  city text,
  address text,
  hours text,
  description text,
  phone text,
  instagram text,
  website text,
  google_maps_url text,
  google_review_url text,
  cover_url text,
  photos text[] not null default '{}',
  price_level smallint check (price_level between 1 and 4),
  table_count int not null default 0 check (table_count between 0 and 200),
  is_published boolean not null default true,
  is_featured boolean not null default false, -- знак «Выбор AZUKITA», ставит только администратор
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists restaurants_owner_idx on public.restaurants (owner_id);

-- Может ли текущий пользователь управлять рестораном (владелец или администратор)
create or replace function public.can_manage_restaurant(p_restaurant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.restaurants r
    where r.id = p_restaurant_id
      and (r.owner_id = auth.uid() or public.is_current_user_admin())
  )
$$;
grant execute on function public.can_manage_restaurant(uuid) to anon, authenticated;

-- Владелец не может сам поменять адрес страницы, владельца и знак «Выбор AZUKITA»
create or replace function public.restaurants_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_current_user_admin() and coalesce(auth.role(), '') <> 'service_role' then
    new.slug := old.slug;
    new.owner_id := old.owner_id;
    new.is_featured := old.is_featured;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists restaurants_guard on public.restaurants;
create trigger restaurants_guard before update on public.restaurants
for each row execute function public.restaurants_guard();

alter table public.restaurants enable row level security;
grant select on public.restaurants to anon, authenticated;
grant insert, update, delete on public.restaurants to authenticated;

drop policy if exists "restaurants: public read" on public.restaurants;
create policy "restaurants: public read" on public.restaurants for select
using (is_published or owner_id = auth.uid() or public.is_current_user_admin());

drop policy if exists "restaurants: admin insert" on public.restaurants;
create policy "restaurants: admin insert" on public.restaurants for insert to authenticated
with check (public.is_current_user_admin());

drop policy if exists "restaurants: owner or admin update" on public.restaurants;
create policy "restaurants: owner or admin update" on public.restaurants for update to authenticated
using (owner_id = auth.uid() or public.is_current_user_admin())
with check (owner_id = auth.uid() or public.is_current_user_admin());

drop policy if exists "restaurants: admin delete" on public.restaurants;
create policy "restaurants: admin delete" on public.restaurants for delete to authenticated
using (public.is_current_user_admin());

-- 2. Приглашения владельцам (видит только администратор) -----------------------
create table if not exists public.restaurant_invites (
  restaurant_id uuid primary key references public.restaurants(id) on delete cascade,
  code text not null unique,
  created_at timestamptz not null default now()
);
alter table public.restaurant_invites enable row level security;
grant select, insert, update, delete on public.restaurant_invites to authenticated;
drop policy if exists "restaurant_invites: admin" on public.restaurant_invites;
create policy "restaurant_invites: admin" on public.restaurant_invites for all to authenticated
using (public.is_current_user_admin()) with check (public.is_current_user_admin());

-- 3. Telegram-группа персонала (видят владелец и администратор, меняет только сервер) ----
create table if not exists public.restaurant_telegram (
  restaurant_id uuid primary key references public.restaurants(id) on delete cascade,
  link_code text not null unique,
  chat_id bigint,
  chat_title text,
  linked_at timestamptz
);
alter table public.restaurant_telegram enable row level security;
grant select on public.restaurant_telegram to authenticated;
drop policy if exists "restaurant_telegram: manager read" on public.restaurant_telegram;
create policy "restaurant_telegram: manager read" on public.restaurant_telegram for select to authenticated
using (public.can_manage_restaurant(restaurant_id));

-- Новому ресторану сразу создаём приглашение и код для Telegram
create or replace function public.restaurants_after_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.restaurant_invites (restaurant_id, code)
  values (new.id, replace(gen_random_uuid()::text, '-', ''))
  on conflict (restaurant_id) do nothing;
  insert into public.restaurant_telegram (restaurant_id, link_code)
  values (new.id, substr(replace(gen_random_uuid()::text, '-', ''), 1, 20))
  on conflict (restaurant_id) do nothing;
  return new;
end $$;
drop trigger if exists restaurants_after_insert on public.restaurants;
create trigger restaurants_after_insert after insert on public.restaurants
for each row execute function public.restaurants_after_insert();

-- Владелец принимает приглашение
create or replace function public.restaurant_claim(p_code text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_owner uuid;
begin
  if auth.uid() is null then raise exception 'Войдите на сайт, чтобы принять приглашение'; end if;
  select i.restaurant_id, r.owner_id into v_id, v_owner
  from public.restaurant_invites i join public.restaurants r on r.id = i.restaurant_id
  where i.code = trim(p_code);
  if v_id is null then raise exception 'Приглашение не найдено или уже использовано'; end if;
  if v_owner is not null and v_owner <> auth.uid() then
    raise exception 'Этот ресторан уже привязан к другому аккаунту';
  end if;
  update public.restaurants set owner_id = auth.uid() where id = v_id;
  delete from public.restaurant_invites where restaurant_id = v_id;
  return v_id;
end $$;
revoke all on function public.restaurant_claim(text) from public, anon;
grant execute on function public.restaurant_claim(text) to authenticated;

-- Отключить Telegram-группу (код для подключения меняется)
create or replace function public.restaurant_unlink_telegram(p_restaurant_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.can_manage_restaurant(p_restaurant_id) then raise exception 'Нет прав'; end if;
  update public.restaurant_telegram
  set chat_id = null, chat_title = null, linked_at = null,
      link_code = substr(replace(gen_random_uuid()::text, '-', ''), 1, 20)
  where restaurant_id = p_restaurant_id;
end $$;
revoke all on function public.restaurant_unlink_telegram(uuid) from public, anon;
grant execute on function public.restaurant_unlink_telegram(uuid) to authenticated;

-- 4. Меню --------------------------------------------------------------------
create table if not exists public.menu_sections (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 60),
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists menu_sections_restaurant_idx on public.menu_sections (restaurant_id, sort_order);

create table if not exists public.menu_items (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  section_id uuid references public.menu_sections(id) on delete set null,
  name text not null check (char_length(trim(name)) between 1 and 100),
  description text check (char_length(description) <= 500),
  price numeric(10, 2) check (price >= 0),
  photo_url text,
  tags text[] not null default '{}',      -- vegan, vegetarian, spicy, gluten_free, new, chef
  allergens text[] not null default '{}', -- 14 аллергенов ЕС
  is_sold_out boolean not null default false,
  is_dish_of_day boolean not null default false,
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists menu_items_restaurant_idx on public.menu_items (restaurant_id, section_id, sort_order);

alter table public.menu_sections enable row level security;
alter table public.menu_items enable row level security;
grant select on public.menu_sections, public.menu_items to anon, authenticated;
grant insert, update, delete on public.menu_sections, public.menu_items to authenticated;

drop policy if exists "menu_sections: read" on public.menu_sections;
create policy "menu_sections: read" on public.menu_sections for select using (
  exists (select 1 from public.restaurants r where r.id = restaurant_id and r.is_published)
  or public.can_manage_restaurant(restaurant_id)
);
drop policy if exists "menu_sections: manage" on public.menu_sections;
create policy "menu_sections: manage" on public.menu_sections for all to authenticated
using (public.can_manage_restaurant(restaurant_id)) with check (public.can_manage_restaurant(restaurant_id));

drop policy if exists "menu_items: read" on public.menu_items;
create policy "menu_items: read" on public.menu_items for select using (
  exists (select 1 from public.restaurants r where r.id = restaurant_id and r.is_published)
  or public.can_manage_restaurant(restaurant_id)
);
drop policy if exists "menu_items: manage" on public.menu_items;
create policy "menu_items: manage" on public.menu_items for all to authenticated
using (public.can_manage_restaurant(restaurant_id)) with check (public.can_manage_restaurant(restaurant_id));

-- 5. Столы и вызовы ------------------------------------------------------------
create table if not exists public.restaurant_tables (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  number int not null check (number between 1 and 200),
  token text not null unique,
  last_call_at timestamptz,
  created_at timestamptz not null default now(),
  unique (restaurant_id, number)
);
alter table public.restaurant_tables enable row level security;
grant select on public.restaurant_tables to authenticated;
drop policy if exists "restaurant_tables: manager read" on public.restaurant_tables;
create policy "restaurant_tables: manager read" on public.restaurant_tables for select to authenticated
using (public.can_manage_restaurant(restaurant_id));

-- Задать число столов. Уже напечатанные QR-коды остаются рабочими.
create or replace function public.restaurant_set_tables(p_restaurant_id uuid, p_count int)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.can_manage_restaurant(p_restaurant_id) then raise exception 'Нет прав'; end if;
  if p_count < 0 or p_count > 200 then raise exception 'Число столов — от 0 до 200'; end if;
  delete from public.restaurant_tables where restaurant_id = p_restaurant_id and number > p_count;
  insert into public.restaurant_tables (restaurant_id, number, token)
  select p_restaurant_id, n, replace(gen_random_uuid()::text, '-', '')
  from generate_series(1, p_count) as n
  on conflict (restaurant_id, number) do nothing;
  update public.restaurants set table_count = p_count where id = p_restaurant_id;
end $$;
revoke all on function public.restaurant_set_tables(uuid, int) from public, anon;
grant execute on function public.restaurant_set_tables(uuid, int) to authenticated;

-- Журнал вызовов (пишет только сервер, нужен для будущей статистики)
create table if not exists public.restaurant_table_calls (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  table_number int not null,
  kind text not null check (kind in ('waiter', 'bill_cash', 'bill_card')),
  created_at timestamptz not null default now()
);
create index if not exists restaurant_table_calls_idx on public.restaurant_table_calls (restaurant_id, created_at desc);
alter table public.restaurant_table_calls enable row level security;
grant select on public.restaurant_table_calls to authenticated;
drop policy if exists "restaurant_table_calls: manager read" on public.restaurant_table_calls;
create policy "restaurant_table_calls: manager read" on public.restaurant_table_calls for select to authenticated
using (public.can_manage_restaurant(restaurant_id));

-- 6. Отзывы и рейтинг ----------------------------------------------------------
create table if not exists public.restaurant_reviews (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  author_name text not null check (char_length(trim(author_name)) between 1 and 60),
  rating smallint not null check (rating between 1 and 5),
  comment text check (char_length(comment) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (restaurant_id, user_id)
);
create index if not exists restaurant_reviews_restaurant_idx on public.restaurant_reviews (restaurant_id, created_at desc);
alter table public.restaurant_reviews enable row level security;
grant select on public.restaurant_reviews to anon, authenticated;
grant insert, update, delete on public.restaurant_reviews to authenticated;

drop policy if exists "restaurant_reviews: public read" on public.restaurant_reviews;
create policy "restaurant_reviews: public read" on public.restaurant_reviews for select using (true);
drop policy if exists "restaurant_reviews: own insert" on public.restaurant_reviews;
create policy "restaurant_reviews: own insert" on public.restaurant_reviews for insert to authenticated
with check (
  user_id = auth.uid()
  and exists (select 1 from public.restaurants r where r.id = restaurant_id and r.is_published and coalesce(r.owner_id, '00000000-0000-0000-0000-000000000000'::uuid) <> auth.uid())
);
drop policy if exists "restaurant_reviews: own update" on public.restaurant_reviews;
create policy "restaurant_reviews: own update" on public.restaurant_reviews for update to authenticated
using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "restaurant_reviews: own or admin delete" on public.restaurant_reviews;
create policy "restaurant_reviews: own or admin delete" on public.restaurant_reviews for delete to authenticated
using (user_id = auth.uid() or public.is_current_user_admin());

create or replace view public.restaurant_ratings
with (security_invoker = on) as
select restaurant_id, round(avg(rating)::numeric, 1) as avg_rating, count(*)::int as reviews_count
from public.restaurant_reviews
group by restaurant_id;
grant select on public.restaurant_ratings to anon, authenticated;

-- 7. Афиша ---------------------------------------------------------------------
create table if not exists public.restaurant_events (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 100),
  description text check (char_length(description) <= 1500),
  starts_at timestamptz not null,
  image_url text,
  specialist_ids uuid[] not null default '{}', -- «Играет DJ X»: специалисты сайта
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists restaurant_events_time_idx on public.restaurant_events (starts_at);
alter table public.restaurant_events enable row level security;
grant select on public.restaurant_events to anon, authenticated;
grant insert, update, delete on public.restaurant_events to authenticated;

drop policy if exists "restaurant_events: read" on public.restaurant_events;
create policy "restaurant_events: read" on public.restaurant_events for select using (
  (is_active and exists (select 1 from public.restaurants r where r.id = restaurant_id and r.is_published))
  or public.can_manage_restaurant(restaurant_id)
);
drop policy if exists "restaurant_events: manage" on public.restaurant_events;
create policy "restaurant_events: manage" on public.restaurant_events for all to authenticated
using (public.can_manage_restaurant(restaurant_id)) with check (public.can_manage_restaurant(restaurant_id));

-- 8. Заявки на банкет ----------------------------------------------------------
create table if not exists public.banquet_requests (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_name text not null check (char_length(trim(client_name)) between 1 and 80),
  client_phone text not null check (char_length(trim(client_phone)) between 5 and 40),
  event_date date not null,
  guests int not null check (guests between 1 and 2000),
  occasion text,
  budget text,
  needs text[] not null default '{}', -- какие специалисты нужны (ведущий, DJ, фотограф…)
  message text check (char_length(message) <= 1500),
  status text not null default 'new' check (status in ('new', 'in_progress', 'done', 'cancelled')),
  notified_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists banquet_requests_restaurant_idx on public.banquet_requests (restaurant_id, created_at desc);
alter table public.banquet_requests enable row level security;
grant select, insert, update on public.banquet_requests to authenticated;

drop policy if exists "banquet_requests: read" on public.banquet_requests;
create policy "banquet_requests: read" on public.banquet_requests for select to authenticated
using (user_id = auth.uid() or public.can_manage_restaurant(restaurant_id));
drop policy if exists "banquet_requests: insert" on public.banquet_requests;
create policy "banquet_requests: insert" on public.banquet_requests for insert to authenticated
with check (
  user_id = auth.uid() and status = 'new' and notified_at is null
  and exists (select 1 from public.restaurants r where r.id = restaurant_id and r.is_published)
);
drop policy if exists "banquet_requests: manager update" on public.banquet_requests;
create policy "banquet_requests: manager update" on public.banquet_requests for update to authenticated
using (public.can_manage_restaurant(restaurant_id)) with check (public.can_manage_restaurant(restaurant_id));

-- 9. Хранилище фото ресторанов --------------------------------------------------
--    Каждый загружает только в свою папку (id пользователя), администратор — куда угодно.
insert into storage.buckets (id, name, public)
values ('restaurants', 'restaurants', true)
on conflict (id) do update set public = true;

drop policy if exists "restaurants bucket: public read" on storage.objects;
create policy "restaurants bucket: public read" on storage.objects for select
using (bucket_id = 'restaurants');

drop policy if exists "restaurants bucket: own insert" on storage.objects;
create policy "restaurants bucket: own insert" on storage.objects for insert to authenticated
with check (
  bucket_id = 'restaurants'
  and ((storage.foldername(name))[1] = auth.uid()::text or public.is_current_user_admin())
);

drop policy if exists "restaurants bucket: own delete" on storage.objects;
create policy "restaurants bucket: own delete" on storage.objects for delete to authenticated
using (
  bucket_id = 'restaurants'
  and ((storage.foldername(name))[1] = auth.uid()::text or public.is_current_user_admin())
);
