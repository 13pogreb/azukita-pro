-- Закрываем дыры безопасности, найденные при проверке (декабрь 2026).
-- Выполнить один раз: Supabase → SQL Editor → New query → вставить → Run.
-- Скрипт можно запускать повторно. Данные и файлы он не удаляет.

begin;

-- ─────────────────────────────────────────────────────────────
-- 1. Настройки сайта (номер Google Analytics и т.п.) меняет только администратор
-- ─────────────────────────────────────────────────────────────
drop policy if exists "Allow authenticated upsert site_settings" on public.site_settings;
drop policy if exists "Public read site_settings" on public.site_settings;   -- дубль «Allow read site_settings»
drop policy if exists "site_settings: admin write" on public.site_settings;
create policy "site_settings: admin write" on public.site_settings
  for all to authenticated
  using (public.is_current_user_admin())
  with check (public.is_current_user_admin());
revoke insert, update, delete, truncate on public.site_settings from anon;

-- Если в настройке уже лежит что-то кроме номера G-XXXX — очищаем
update public.site_settings
   set value = ''
 where key = 'ga_measurement_id'
   and coalesce(value, '') <> ''
   and upper(trim(value)) !~ '^G-[A-Z0-9]{4,20}$';

-- ─────────────────────────────────────────────────────────────
-- 2. Хранилище: каждый трогает только свою папку
-- ─────────────────────────────────────────────────────────────
-- Старые правила разрешали любому вошедшему удалять и загружать файлы где угодно.
-- Остаются правила «avatars+portfolio: own folder insert/delete» и «public read».
drop policy if exists "Auth Delete Portfolio" on storage.objects;
drop policy if exists "Auth Upload Portfolio" on storage.objects;
drop policy if exists "Authenticated users can upload avatars" on storage.objects;
drop policy if exists "Anyone can read avatars" on storage.objects;   -- дубль public read
drop policy if exists "Public Access Portfolio" on storage.objects;   -- дубль public read

-- Только картинки (без SVG: в нём может быть скрипт) и разумный размер
update storage.buckets
   set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']
 where id = 'avatars';
update storage.buckets
   set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'],
       file_size_limit = 10485760
 where id = 'promos';

-- ─────────────────────────────────────────────────────────────
-- 3. Заявки: клиент и специалист меняют только то, что им положено
-- ─────────────────────────────────────────────────────────────
-- Новая заявка от клиента всегда начинается со статуса «Новая» и без цены специалиста
create or replace function public.requests_participant_insert_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user in ('authenticated', 'anon') and not public.is_current_user_admin() then
    new.status         := 'new';
    new.offered_price  := null;
    new.deal_amount    := null;
    new.proposed_date  := null;
    new.proposed_price := null;
    new.proposal_note  := null;
    new.reject_reason  := null;
  end if;
  return new;
end $$;

drop trigger if exists requests_participant_insert_guard on public.requests;
create trigger requests_participant_insert_guard
  before insert on public.requests
  for each row execute function public.requests_participant_insert_guard();

create or replace function public.requests_participant_guard()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  -- Администратор и сервер (в т.ч. функции баллов) меняют что угодно
  if current_user not in ('authenticated', 'anon') or public.is_current_user_admin() then
    return new;
  end if;

  -- Эти поля не меняет никто из участников
  new.id            := old.id;
  new.client_id     := old.client_id;
  new.specialist_id := old.specialist_id;
  new.service_id    := old.service_id;
  new.created_at    := old.created_at;
  -- Данные клиента из заявки
  new.client_name   := old.client_name;
  new.client_phone  := old.client_phone;
  new.city          := old.city;
  new.budget        := old.budget;
  new.message       := old.message;

  if v_uid is not distinct from old.specialist_id then
    -- Специалист: статус, своя цена, сумма сделки, встречное предложение, причина отказа.
    -- Дату мероприятия меняет только согласие клиента на предложение.
    new.event_date := old.event_date;
    return new;
  end if;

  if v_uid is not distinct from old.client_id then
    -- Клиент: только отменить заявку или согласиться на предложение специалиста
    new.offered_price  := old.offered_price;
    new.deal_amount    := old.deal_amount;
    new.proposed_date  := old.proposed_date;
    new.proposed_price := old.proposed_price;
    new.proposal_note  := old.proposal_note;
    new.reject_reason  := old.reject_reason;
    new.event_date     := old.event_date;

    if new.status is distinct from old.status then
      if new.status = 'cancelled'
         and old.status in ('new', 'review', 'pending', 'accepted', 'awaiting_payment') then
        null;
      elsif new.status = 'accepted' and old.status = 'review' then
        new.event_date    := coalesce(old.proposed_date, old.event_date);
        new.offered_price := coalesce(old.proposed_price, old.offered_price);
      else
        raise exception 'Клиент может только отменить заявку или согласиться на предложение специалиста';
      end if;
    end if;
    return new;
  end if;

  raise exception 'Нет доступа к заявке';
end $$;

drop trigger if exists requests_participant_guard on public.requests;
create trigger requests_participant_guard
  before update on public.requests
  for each row execute function public.requests_participant_guard();

-- ─────────────────────────────────────────────────────────────
-- 4. Отзывы: только по своей выполненной заявке, один на заявку, оценка 1–5
-- ─────────────────────────────────────────────────────────────
-- Сайт сохраняет имя автора, а колонки не было — из-за этого отзывы не сохранялись
alter table public.reviews add column if not exists author_name text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'reviews_rating_range') then
    alter table public.reviews add constraint reviews_rating_range check (rating between 1 and 5);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'reviews_text_length') then
    alter table public.reviews add constraint reviews_text_length
      check (char_length(coalesce(comment, '')) <= 2000 and char_length(coalesce(author_name, '')) <= 100);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'reviews_one_per_request') then
    alter table public.reviews add constraint reviews_one_per_request unique (request_id);
  end if;
end $$;

drop policy if exists "Authenticated users can leave reviews" on public.reviews;
drop policy if exists "reviews: client of completed request" on public.reviews;
create policy "reviews: client of completed request" on public.reviews
  for insert to authenticated
  with check (
    client_id = auth.uid()
    and exists (
      select 1 from public.requests r
       where r.id = reviews.request_id
         and r.client_id = auth.uid()
         and r.specialist_id = reviews.specialist_id
         and r.status = 'completed'
    )
  );
drop policy if exists "reviews: admin delete" on public.reviews;
create policy "reviews: admin delete" on public.reviews
  for delete to authenticated
  using (public.is_current_user_admin());
revoke insert, update, delete, truncate on public.reviews from anon;

-- ─────────────────────────────────────────────────────────────
-- 5. Мелочи из советника Supabase: закрепляем search_path у служебных функций
-- ─────────────────────────────────────────────────────────────
do $$
declare f regprocedure;
begin
  for f in
    select p.oid::regprocedure
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname in ('specialist_crm_touch', 'loyalty_programs_touch', 'loyalty_parse_amount',
                         'loyalty_order_amount', 'requests_loyalty_guard',
                         'requests_loyalty_insert_guard', 'planner_touch')
  loop
    execute format('alter function %s set search_path = public', f);
  end loop;
end $$;

commit;
