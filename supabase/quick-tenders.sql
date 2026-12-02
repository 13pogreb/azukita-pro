-- «Быстрый тендер»: клиент указывает задачу и бюджет, специалисты присылают слепые отклики,
-- клиент выбирает одно предложение — и сайт сам создаёт обычную заявку с победителем
-- (чат, CRM специалиста и CRM админки с комиссией 10% подхватывают её автоматически).
--
-- Выполнить один раз: Supabase → SQL Editor → New query → вставить → Run.
-- Скрипт можно запускать повторно.
--
-- Все изменения (создание, отклик, выбор, отмена) идут только через функции ниже,
-- поэтому правила (порог 65%, один отклик, только открытый тендер) проверяет сама база.

-- 1. Тендеры ------------------------------------------------------------------
create table if not exists public.quick_tenders (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references auth.users(id) on delete cascade,
  category text not null,
  event_date date not null,
  location text not null,
  description text not null,
  budget numeric(12, 2) not null check (budget >= 100),
  min_price_threshold numeric(12, 2) not null,
  status text not null default 'open'
    check (status in ('open', 'selected', 'closed', 'cancelled')),
  selected_bid_id uuid,
  request_id uuid references public.requests(id) on delete set null,
  expires_at timestamptz not null,
  selected_at timestamptz,
  cancelled_at timestamptz,
  -- служебные отметки, чтобы Telegram-уведомления не уходили дважды
  notified_new_at timestamptz,
  notified_bid_at timestamptz,
  notified_selected_at timestamptz,
  created_at timestamptz not null default now(),
  check (min_price_threshold > 0 and min_price_threshold <= budget)
);
create index if not exists quick_tenders_open_idx on public.quick_tenders (status, category, expires_at);
create index if not exists quick_tenders_client_idx on public.quick_tenders (client_id, created_at desc);

-- Имя и телефон клиента — отдельно: их видят только сам клиент и администратор,
-- победителю они передаются в обычной заявке после выбора.
create table if not exists public.quick_tender_contacts (
  tender_id uuid primary key references public.quick_tenders(id) on delete cascade,
  client_name text not null,
  client_phone text not null
);

-- 2. Отклики ------------------------------------------------------------------
create table if not exists public.quick_tender_bids (
  id uuid primary key default gen_random_uuid(),
  tender_id uuid not null references public.quick_tenders(id) on delete cascade,
  specialist_id uuid not null references auth.users(id) on delete cascade,
  price numeric(12, 2) not null check (price > 0),
  pitch text not null check (char_length(pitch) between 1 and 600),
  status text not null default 'submitted' check (status in ('submitted', 'won', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tender_id, specialist_id)
);
create index if not exists quick_tender_bids_specialist_idx on public.quick_tender_bids (specialist_id, created_at desc);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'quick_tenders_selected_bid_fk') then
    alter table public.quick_tenders
      add constraint quick_tenders_selected_bid_fk
      foreign key (selected_bid_id) references public.quick_tender_bids(id) on delete set null;
  end if;
end $$;

-- Страховка: ставка никогда не бывает ниже порога, даже если кто-то обойдёт функции
create or replace function public.quick_tender_bid_check()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_min numeric;
begin
  select min_price_threshold into v_min from public.quick_tenders where id = new.tender_id;
  if v_min is null then raise exception 'Тендер не найден'; end if;
  if new.price < v_min then
    raise exception 'Цена не может быть ниже % €', v_min;
  end if;
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists quick_tender_bid_check on public.quick_tender_bids;
create trigger quick_tender_bid_check
before insert or update on public.quick_tender_bids
for each row execute function public.quick_tender_bid_check();

-- 3. Права доступа (RLS) ------------------------------------------------------
alter table public.quick_tenders enable row level security;
alter table public.quick_tender_contacts enable row level security;
alter table public.quick_tender_bids enable row level security;

revoke all on public.quick_tenders, public.quick_tender_contacts, public.quick_tender_bids from anon, authenticated;
grant select on public.quick_tenders, public.quick_tender_contacts, public.quick_tender_bids to authenticated;

-- Специалист этой категории (одобренный администратором)
create or replace function public.quick_tender_is_specialist_for(p_category text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and p.role = 'specialist'
      and p.moderation_status = 'approved'
      and coalesce(p.is_active, true)
      and exists (
        select 1 from unnest(string_to_array(coalesce(p.category, ''), ',')) c
        where trim(c) = p_category
      )
  );
$$;
revoke all on function public.quick_tender_is_specialist_for(text) from public, anon;
grant execute on function public.quick_tender_is_specialist_for(text) to authenticated;

-- Тендер видят: владелец; специалисты его категории, пока он открыт;
-- специалист, который откликался (чтобы узнать итог); администратор.
drop policy if exists "quick_tenders: read" on public.quick_tenders;
create policy "quick_tenders: read"
on public.quick_tenders for select to authenticated
using (
  client_id = auth.uid()
  or public.is_current_user_admin()
  or (status = 'open' and expires_at > now() and public.quick_tender_is_specialist_for(category))
  or exists (
    select 1 from public.quick_tender_bids b
    where b.tender_id = quick_tenders.id and b.specialist_id = auth.uid()
  )
);

drop policy if exists "quick_tender_contacts: owner and admin" on public.quick_tender_contacts;
create policy "quick_tender_contacts: owner and admin"
on public.quick_tender_contacts for select to authenticated
using (
  public.is_current_user_admin()
  or exists (select 1 from public.quick_tenders t where t.id = tender_id and t.client_id = auth.uid())
);

-- Отклики напрямую видят только автор отклика и администратор.
-- Клиент получает отклики на свой тендер через функцию quick_tender_offers — без имён.
drop policy if exists "quick_tender_bids: own and admin" on public.quick_tender_bids;
create policy "quick_tender_bids: own and admin"
on public.quick_tender_bids for select to authenticated
using (specialist_id = auth.uid() or public.is_current_user_admin());

-- 4. Функции ------------------------------------------------------------------

-- Создать тендер. Порог = 65% от бюджета, округлённо вверх до евро.
create or replace function public.quick_tender_create(
  p_category text,
  p_event_date date,
  p_location text,
  p_description text,
  p_budget numeric,
  p_client_name text,
  p_client_phone text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_budget numeric := round(coalesce(p_budget, 0), 2);
  v_expires timestamptz;
begin
  if auth.uid() is null then raise exception 'Войдите, чтобы создать тендер'; end if;
  if coalesce(trim(p_category), '') = '' then raise exception 'Выберите категорию специалиста'; end if;
  if p_event_date is null or p_event_date < current_date then raise exception 'Укажите дату мероприятия (не раньше сегодняшней)'; end if;
  if p_event_date > current_date + interval '2 years' then raise exception 'Дата слишком далеко в будущем'; end if;
  if coalesce(trim(p_location), '') = '' then raise exception 'Укажите город или место'; end if;
  if char_length(trim(coalesce(p_description, ''))) < 10 then raise exception 'Опишите задачу хотя бы парой предложений'; end if;
  if char_length(p_description) > 1500 then raise exception 'Описание слишком длинное (максимум 1500 символов)'; end if;
  if v_budget < 100 then raise exception 'Бюджет должен быть не меньше 100 €'; end if;
  if v_budget > 1000000 then raise exception 'Проверьте сумму бюджета'; end if;
  if coalesce(trim(p_client_name), '') = '' then raise exception 'Укажите ваше имя'; end if;
  if char_length(regexp_replace(coalesce(p_client_phone, ''), '\D', '', 'g')) < 6 then
    raise exception 'Укажите телефон для связи';
  end if;
  -- Не больше 5 открытых тендеров одновременно (защита от спама)
  if (select count(*) from public.quick_tenders
      where client_id = auth.uid() and status = 'open' and expires_at > now()) >= 5 then
    raise exception 'У вас уже 5 открытых тендеров. Дождитесь откликов или отмените ненужные';
  end if;

  -- Тендер открыт 7 дней, но не дольше конца дня мероприятия
  v_expires := least(now() + interval '7 days', (p_event_date + 1)::timestamptz);

  insert into public.quick_tenders
    (client_id, category, event_date, location, description, budget, min_price_threshold, expires_at)
  values
    (auth.uid(), trim(p_category), p_event_date, trim(p_location), trim(p_description),
     v_budget, ceil(v_budget * 0.65), v_expires)
  returning id into v_id;

  insert into public.quick_tender_contacts (tender_id, client_name, client_phone)
  values (v_id, trim(p_client_name), trim(p_client_phone));

  return v_id;
end $$;
revoke all on function public.quick_tender_create(text, date, text, text, numeric, text, text) from public, anon;
grant execute on function public.quick_tender_create(text, date, text, text, numeric, text, text) to authenticated;

-- Отправить или обновить свой отклик (один на тендер)
create or replace function public.quick_tender_bid(p_tender_id uuid, p_price numeric, p_pitch text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_t public.quick_tenders%rowtype;
  v_id uuid;
  v_price numeric := round(coalesce(p_price, 0), 2);
begin
  if auth.uid() is null then raise exception 'Войдите, чтобы откликнуться'; end if;
  select * into v_t from public.quick_tenders where id = p_tender_id for update;
  if not found then raise exception 'Тендер не найден'; end if;
  if v_t.status <> 'open' or v_t.expires_at <= now() then raise exception 'Тендер уже закрыт'; end if;
  if v_t.client_id = auth.uid() then raise exception 'Нельзя откликнуться на свой тендер'; end if;
  if not public.quick_tender_is_specialist_for(v_t.category) then
    raise exception 'Откликаться могут только специалисты категории «%»', v_t.category;
  end if;
  if v_price < v_t.min_price_threshold then
    raise exception 'Цена не может быть ниже % €', v_t.min_price_threshold;
  end if;
  if v_price > v_t.budget * 3 then raise exception 'Проверьте цену: она намного выше бюджета клиента'; end if;
  if char_length(trim(coalesce(p_pitch, ''))) = 0 then raise exception 'Напишите пару слов клиенту'; end if;
  if char_length(p_pitch) > 600 then raise exception 'Сообщение слишком длинное (максимум 600 символов)'; end if;

  insert into public.quick_tender_bids (tender_id, specialist_id, price, pitch)
  values (p_tender_id, auth.uid(), v_price, trim(p_pitch))
  on conflict (tender_id, specialist_id)
  do update set price = excluded.price, pitch = excluded.pitch
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.quick_tender_bid(uuid, numeric, text) from public, anon;
grant execute on function public.quick_tender_bid(uuid, numeric, text) to authenticated;

-- Предложения для клиента: вслепую (номер, цена, текст). Имя — только у выбранного.
create or replace function public.quick_tender_offers(p_tender_id uuid)
returns table (
  id uuid,
  offer_no integer,
  price numeric,
  pitch text,
  status text,
  created_at timestamptz,
  updated_at timestamptz,
  specialist_id uuid
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.quick_tenders t
    where t.id = p_tender_id and (t.client_id = auth.uid() or public.is_current_user_admin())
  ) then
    raise exception 'Нет доступа к тендеру';
  end if;
  return query
    select b.id,
           (row_number() over (order by b.created_at, b.id))::integer,
           b.price, b.pitch, b.status, b.created_at, b.updated_at,
           case when b.status = 'won' or public.is_current_user_admin() then b.specialist_id end
      from public.quick_tender_bids b
     where b.tender_id = p_tender_id
     order by b.created_at, b.id;
end $$;
revoke all on function public.quick_tender_offers(uuid) from public, anon;
grant execute on function public.quick_tender_offers(uuid) to authenticated;

-- Количество откликов на тендеры клиента (для списка «Мои тендеры»)
create or replace function public.quick_tender_offer_counts(p_ids uuid[])
returns table (tender_id uuid, offers integer)
language sql
stable
security definer
set search_path = public
as $$
  select b.tender_id, count(*)::integer
    from public.quick_tender_bids b
    join public.quick_tenders t on t.id = b.tender_id
   where b.tender_id = any(p_ids)
     and (t.client_id = auth.uid() or public.is_current_user_admin())
   group by b.tender_id;
$$;
revoke all on function public.quick_tender_offer_counts(uuid[]) from public, anon;
grant execute on function public.quick_tender_offer_counts(uuid[]) to authenticated;

-- Выбрать предложение: закрывает тендер, создаёт заявку «В работе» и строку в CRM админки (10%)
create or replace function public.quick_tender_select(p_bid_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_b public.quick_tender_bids%rowtype;
  v_t public.quick_tenders%rowtype;
  v_c public.quick_tender_contacts%rowtype;
  v_req uuid;
begin
  if auth.uid() is null then raise exception 'Войдите, чтобы выбрать предложение'; end if;
  select * into v_b from public.quick_tender_bids where id = p_bid_id;
  if not found then raise exception 'Предложение не найдено'; end if;
  select * into v_t from public.quick_tenders where id = v_b.tender_id for update;
  if v_t.client_id <> auth.uid() then raise exception 'Выбрать предложение может только автор тендера'; end if;
  if v_t.status <> 'open' then raise exception 'Победитель уже выбран или тендер закрыт'; end if;
  if v_t.expires_at <= now() then raise exception 'Срок тендера истёк'; end if;
  select * into v_c from public.quick_tender_contacts where tender_id = v_t.id;

  insert into public.requests
    (client_id, specialist_id, client_name, client_phone, city, budget, offered_price, event_date, message, status)
  values
    (v_t.client_id, v_b.specialist_id, v_c.client_name, v_c.client_phone, v_t.location,
     v_t.budget::text, v_b.price::text, v_t.event_date,
     '⚡ Быстрый тендер: ' || v_t.category || E'\n' || v_t.description ||
     E'\n\nСогласованная цена: ' || v_b.price || ' €' ||
     E'\nПредложение специалиста: ' || v_b.pitch,
     'accepted')
  returning id into v_req;

  insert into public.request_crm (request_id, deal_amount, commission_percent, admin_note)
  values (v_req, v_b.price, 10, 'Быстрый тендер')
  on conflict (request_id) do nothing;

  update public.quick_tender_bids set status = 'won' where id = v_b.id;
  update public.quick_tender_bids set status = 'rejected' where tender_id = v_t.id and id <> v_b.id;
  update public.quick_tenders
     set status = 'selected', selected_bid_id = v_b.id, request_id = v_req, selected_at = now()
   where id = v_t.id;

  return v_req;
end $$;
revoke all on function public.quick_tender_select(uuid) from public, anon;
grant execute on function public.quick_tender_select(uuid) to authenticated;

-- Отменить тендер (клиент — свой, администратор — любой открытый)
create or replace function public.quick_tender_cancel(p_tender_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_t public.quick_tenders%rowtype;
begin
  select * into v_t from public.quick_tenders where id = p_tender_id for update;
  if not found then raise exception 'Тендер не найден'; end if;
  if v_t.client_id <> auth.uid() and not public.is_current_user_admin() then
    raise exception 'Нет доступа к тендеру';
  end if;
  if v_t.status <> 'open' then raise exception 'Тендер уже закрыт'; end if;
  update public.quick_tenders set status = 'cancelled', cancelled_at = now() where id = p_tender_id;
  update public.quick_tender_bids set status = 'rejected' where tender_id = p_tender_id;
end $$;
revoke all on function public.quick_tender_cancel(uuid) from public, anon;
grant execute on function public.quick_tender_cancel(uuid) to authenticated;

-- Тендеры, у которых истёк срок, переводятся в «closed» (вызывается сайтом при открытии страницы)
create or replace function public.quick_tender_close_expired()
returns void
language sql
security definer
set search_path = public
as $$
  update public.quick_tenders set status = 'closed'
   where status = 'open' and expires_at <= now();
$$;
revoke all on function public.quick_tender_close_expired() from public, anon;
grant execute on function public.quick_tender_close_expired() to authenticated;

-- Проверка после запуска (должно вернуть три строки):
--   select table_name from information_schema.tables
--   where table_schema = 'public' and table_name like 'quick_tender%';
