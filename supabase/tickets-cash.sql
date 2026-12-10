-- ===========================================================================
-- AZUKITA Tickets: оплата наличными на кассе и бесплатная регистрация
-- Запускать в Supabase → SQL Editor после supabase/tickets.sql. Можно запускать повторно.
-- ===========================================================================

-- Мероприятие: разрешена ли оплата на кассе и депозит за одного гостя (0 — бесплатная бронь)
alter table public.events
  add column if not exists cash_enabled boolean not null default false,
  add column if not exists cash_deposit_cents int not null default 200
    check (cash_deposit_cents between 0 and 5000);

grant select (cash_enabled, cash_deposit_cents) on public.events to anon, authenticated;

-- Заказ: способ оплаты, сколько оплачено онлайн и сколько ждём наличными
alter table public.ticket_orders
  add column if not exists pay_mode text not null default 'card' check (pay_mode in ('card', 'cash')),
  add column if not exists online_cents int,
  add column if not exists cash_due_cents int not null default 0 check (cash_due_cents >= 0),
  add column if not exists cash_paid_at timestamptz,
  add column if not exists cash_paid_by uuid,
  -- Фактура на сумму, полученную наличными на кассе
  add column if not exists cash_invoice_series text,
  add column if not exists cash_invoice_number int,
  add column if not exists cash_invoice_year int,
  add column if not exists cash_invoice_issued_at timestamptz;

update public.ticket_orders set online_cents = amount_cents where online_cents is null and pay_mode = 'card';

-- Новый статус reserved — бесплатная бронь без онлайн-оплаты
alter table public.ticket_orders drop constraint if exists ticket_orders_status_check;
alter table public.ticket_orders add constraint ticket_orders_status_check
  check (status in ('pending', 'authorized', 'paid', 'reserved', 'expired', 'cancelled', 'refunded'));

-- Бесплатная регистрация: билет за 0 € и заказ на 0 €
alter table public.ticket_types drop constraint if exists ticket_types_price_cents_check;
alter table public.ticket_types add constraint ticket_types_price_cents_check check (price_cents between 0 and 100000);
alter table public.ticket_orders drop constraint if exists ticket_orders_amount_cents_check;
alter table public.ticket_orders add constraint ticket_orders_amount_cents_check check (amount_cents >= 0);

create unique index if not exists ticket_orders_cash_invoice_uq
  on public.ticket_orders (cash_invoice_series, cash_invoice_year, cash_invoice_number)
  where cash_invoice_number is not null;

-- Отметка входа: пускаем и бронь, и показываем, сколько получить наличными
create or replace function public.tickets_checkin(p_code text, p_event uuid, p_by uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.tickets%rowtype;
  o public.ticket_orders%rowtype;
  due int;
begin
  select * into t from public.tickets where code = upper(trim(p_code)) for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  select * into o from public.ticket_orders where id = t.order_id;
  if t.event_id <> p_event then
    return jsonb_build_object('ok', false, 'reason', 'other_event', 'code', t.code);
  end if;
  if o.status not in ('paid', 'authorized', 'reserved') then
    return jsonb_build_object('ok', false, 'reason', o.status, 'code', t.code);
  end if;
  due := case when o.cash_paid_at is null then o.cash_due_cents else 0 end;
  if t.checked_in_at is not null then
    return jsonb_build_object('ok', false, 'reason', 'used', 'at', t.checked_in_at, 'code', t.code,
      'name', o.buyer_name, 'type', t.type_name, 'order', o.id, 'cash_due', due);
  end if;
  update public.tickets set checked_in_at = now(), checked_in_by = p_by where id = t.id;
  return jsonb_build_object('ok', true, 'code', t.code, 'name', o.buyer_name, 'type', t.type_name,
    'seats', t.seats, 'order', o.id, 'cash_due', due, 'order_tickets', o.quantity);
end;
$$;

revoke all on function public.tickets_checkin(text, uuid, uuid) from public, anon, authenticated;
grant execute on function public.tickets_checkin(text, uuid, uuid) to service_role;
