-- ===========================================================================
-- AZUKITA Tickets: продажа билетов на свои мероприятия (этап 1)
-- Запускать в Supabase → SQL Editor после supabase/events-afisha.sql.
-- Скрипт можно запускать повторно: он ничего не удаляет из данных.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 1. Новые поля мероприятия
-- ---------------------------------------------------------------------------
alter table public.events
  -- Организует AZUKITA (золотой блок в афише)
  add column if not exists organized_by_azukita boolean not null default false,
  -- Совместно с партнёром (подпись «Совместно с …»)
  add column if not exists partner_name text check (partner_name is null or char_length(partner_name) <= 120),
  -- Билеты продаём сами через Stripe
  add column if not exists tickets_enabled boolean not null default false,
  -- Ставка IVA в цене билета: 21 — игры и вечеринки, 10 — концерты и спектакли
  add column if not exists vat_rate int not null default 21 check (vat_rate in (10, 21)),
  -- Порог «состоится от N гостей» (null — состоится в любом случае)
  add column if not exists min_guests int check (min_guests is null or min_guests between 2 and 5000),
  -- Когда принимаем решение по порогу
  add column if not exists decision_at timestamptz,
  add column if not exists sales_open_at timestamptz,
  add column if not exists sales_close_at timestamptz,
  -- Что входит в билет и правила возврата (показываются у кнопки оплаты)
  add column if not exists includes_text text check (includes_text is null or char_length(includes_text) <= 600),
  add column if not exists refund_policy text check (refund_policy is null or char_length(refund_policy) <= 400),
  -- on_sale — продажи идут, confirmed — порог набран, failed — порог не набран, cancelled — отменено
  add column if not exists tickets_status text not null default 'on_sale'
    check (tickets_status in ('on_sale', 'confirmed', 'failed', 'cancelled')),
  -- Сколько билетов продано (для карточек; точный остаток считается по ticket_types)
  add column if not exists tickets_sold int not null default 0,
  add column if not exists tickets_capacity int not null default 0;

create index if not exists events_azukita_idx on public.events (starts_at)
  where organized_by_azukita and moderation_status = 'approved' and not archived;

-- Публичные колонки афиши (служебное — нет)
grant select (
  organized_by_azukita, partner_name, tickets_enabled, vat_rate, min_guests, decision_at,
  sales_open_at, sales_close_at, includes_text, refund_policy, tickets_status, tickets_sold, tickets_capacity
) on public.events to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Типы билетов
-- ---------------------------------------------------------------------------
create table if not exists public.ticket_types (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  description text check (description is null or char_length(description) <= 200),
  -- Цена с IVA в центах
  price_cents int not null check (price_cents between 100 and 100000),
  capacity int not null check (capacity between 1 and 10000),
  -- Занято: оплачено + ждёт оплаты (освобождается, если оплата не прошла)
  taken int not null default 0 check (taken >= 0),
  -- Сколько мест в одном билете (столик на 4 — 4 гостя)
  seats int not null default 1 check (seats between 1 and 20),
  sort int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check (taken <= capacity)
);
create index if not exists ticket_types_event_idx on public.ticket_types (event_id, sort);

-- ---------------------------------------------------------------------------
-- 3. Заказы и билеты
-- ---------------------------------------------------------------------------
create table if not exists public.ticket_orders (
  id uuid primary key default gen_random_uuid(),
  -- Секрет ссылки на заказ (/tickets/order/<token>); знает только покупатель
  token text not null unique check (char_length(token) between 20 and 64),
  event_id uuid not null references public.events(id) on delete restrict,
  -- pending — ждём оплату, authorized — деньги заморожены до порога, paid — оплачено,
  -- expired — оплата не прошла, cancelled — заморозка снята (порог не набран), refunded — возврат
  status text not null default 'pending'
    check (status in ('pending', 'authorized', 'paid', 'expired', 'cancelled', 'refunded')),
  items jsonb not null,
  quantity int not null check (quantity between 1 and 20),
  guests int not null check (guests between 1 and 200),
  amount_cents int not null check (amount_cents > 0),
  base_cents int not null,
  vat_cents int not null,
  vat_rate int not null check (vat_rate in (10, 21)),
  capture_manual boolean not null default false,
  email text check (email is null or char_length(email) <= 200),
  buyer_name text check (buyer_name is null or char_length(buyer_name) <= 120),
  phone text check (phone is null or char_length(phone) <= 40),
  user_id uuid references auth.users(id) on delete set null,
  -- Полная фактура на компанию (по галочке)
  company_name text check (company_name is null or char_length(company_name) <= 200),
  company_nif text check (company_nif is null or char_length(company_nif) <= 30),
  company_address text check (company_address is null or char_length(company_address) <= 300),
  stripe_session_id text unique,
  stripe_payment_intent text,
  -- Фактура: серия T (упрощённая) или F (полная), номер по порядку внутри года
  invoice_series text,
  invoice_number int,
  invoice_year int,
  invoice_issued_at timestamptz,
  -- Исправительная фактура при возврате
  rect_number int,
  rect_year int,
  rect_issued_at timestamptz,
  telegram_chat_id bigint,
  reminded_at timestamptz,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  closed_at timestamptz
);
create index if not exists ticket_orders_event_idx on public.ticket_orders (event_id, status);
create index if not exists ticket_orders_user_idx on public.ticket_orders (user_id, created_at desc);
create unique index if not exists ticket_orders_invoice_uq on public.ticket_orders (invoice_series, invoice_year, invoice_number)
  where invoice_number is not null;

create table if not exists public.tickets (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.ticket_orders(id) on delete cascade,
  event_id uuid not null references public.events(id) on delete restrict,
  ticket_type_id uuid references public.ticket_types(id) on delete set null,
  type_name text not null,
  seats int not null default 1,
  -- Код на билете и в QR (AZK-XXXXXXXX), его проверяет сканер
  code text not null unique check (code ~ '^AZK-[A-Z0-9]{8}$'),
  checked_in_at timestamptz,
  checked_in_by uuid,
  created_at timestamptz not null default now()
);
create index if not exists tickets_order_idx on public.tickets (order_id);
create index if not exists tickets_event_idx on public.tickets (event_id);

create table if not exists public.ticket_invoice_counters (
  series text not null,
  year int not null,
  last int not null default 0,
  primary key (series, year)
);

-- Всё это видит и меняет только сервер сайта (секретный ключ)
alter table public.ticket_types enable row level security;
alter table public.ticket_orders enable row level security;
alter table public.tickets enable row level security;
alter table public.ticket_invoice_counters enable row level security;
revoke all on public.ticket_orders, public.tickets, public.ticket_invoice_counters from anon, authenticated;
revoke all on public.ticket_types from anon, authenticated;
-- Типы билетов опубликованных мероприятий видны всем (цены и остаток)
grant select (id, event_id, name, description, price_cents, capacity, taken, seats, sort, active) on public.ticket_types to anon, authenticated;
drop policy if exists "ticket types: public" on public.ticket_types;
create policy "ticket types: public" on public.ticket_types
  for select to anon, authenticated
  using (active and exists (
    select 1 from public.events e
    where e.id = event_id and e.moderation_status = 'approved' and e.tickets_enabled
  ));

-- ---------------------------------------------------------------------------
-- 4. Функции (вызывает только сервер сайта)
-- ---------------------------------------------------------------------------

-- Бронирует места на время оплаты. items: [{"type_id": "...", "qty": 2}]. true — места есть.
create or replace function public.tickets_reserve(p_event uuid, p_items jsonb)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  it jsonb;
  t public.ticket_types%rowtype;
  q int;
begin
  for it in select * from jsonb_array_elements(p_items) loop
    q := (it->>'qty')::int;
    select * into t from public.ticket_types
      where id = (it->>'type_id')::uuid and event_id = p_event and active
      for update;
    if not found or q is null or q < 1 or t.taken + q > t.capacity then
      raise exception 'sold_out';
    end if;
    update public.ticket_types set taken = taken + q where id = t.id;
  end loop;
  update public.events e set tickets_sold = coalesce((
    select sum(tt.taken * tt.seats) from public.ticket_types tt where tt.event_id = p_event), 0)
  where e.id = p_event;
  return true;
exception when others then
  if sqlerrm = 'sold_out' then return false; end if;
  raise;
end;
$$;

-- Освобождает места заказа (оплата не прошла, заморозка снята, возврат). Повторный вызов безопасен.
create or replace function public.tickets_release(p_order uuid, p_new_status text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.ticket_orders%rowtype;
  it jsonb;
begin
  if p_new_status not in ('expired', 'cancelled', 'refunded') then raise exception 'bad status'; end if;
  select * into o from public.ticket_orders where id = p_order for update;
  if not found or o.status in ('expired', 'cancelled', 'refunded') then return false; end if;
  for it in select * from jsonb_array_elements(o.items) loop
    update public.ticket_types set taken = greatest(0, taken - (it->>'qty')::int)
      where id = (it->>'type_id')::uuid;
  end loop;
  update public.ticket_orders set status = p_new_status, closed_at = now() where id = p_order;
  update public.events e set tickets_sold = coalesce((
    select sum(tt.taken * tt.seats) from public.ticket_types tt where tt.event_id = o.event_id), 0)
  where e.id = o.event_id;
  return true;
end;
$$;

-- Следующий номер фактуры в серии за год (без пропусков, по порядку)
create or replace function public.tickets_next_invoice(p_series text, p_year int)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare n int;
begin
  insert into public.ticket_invoice_counters (series, year, last) values (p_series, p_year, 1)
  on conflict (series, year) do update set last = public.ticket_invoice_counters.last + 1
  returning last into n;
  return n;
end;
$$;

-- Отметка входа: проходит только один раз
create or replace function public.tickets_checkin(p_code text, p_event uuid, p_by uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.tickets%rowtype;
  o public.ticket_orders%rowtype;
begin
  select * into t from public.tickets where code = upper(trim(p_code)) for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  select * into o from public.ticket_orders where id = t.order_id;
  if t.event_id <> p_event then
    return jsonb_build_object('ok', false, 'reason', 'other_event', 'code', t.code);
  end if;
  if o.status not in ('paid', 'authorized') then
    return jsonb_build_object('ok', false, 'reason', o.status, 'code', t.code);
  end if;
  if t.checked_in_at is not null then
    return jsonb_build_object('ok', false, 'reason', 'used', 'at', t.checked_in_at, 'code', t.code,
      'name', o.buyer_name, 'type', t.type_name);
  end if;
  update public.tickets set checked_in_at = now(), checked_in_by = p_by where id = t.id;
  return jsonb_build_object('ok', true, 'code', t.code, 'name', o.buyer_name, 'type', t.type_name, 'seats', t.seats);
end;
$$;

revoke all on function public.tickets_reserve(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.tickets_release(uuid, text) from public, anon, authenticated;
revoke all on function public.tickets_next_invoice(text, int) from public, anon, authenticated;
revoke all on function public.tickets_checkin(text, uuid, uuid) from public, anon, authenticated;
grant execute on function public.tickets_reserve(uuid, jsonb) to service_role;
grant execute on function public.tickets_release(uuid, text) to service_role;
grant execute on function public.tickets_next_invoice(text, int) to service_role;
grant execute on function public.tickets_checkin(text, uuid, uuid) to service_role;
