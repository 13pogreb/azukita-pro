-- CRM для заявок в админке: комиссия, заметки, напоминания.
-- Выполнить один раз: Supabase → SQL Editor → New query → вставить → Run.
-- Скрипт можно запускать повторно.

-- 1. Данные CRM по каждой заявке. Видит и меняет только администратор.
create table if not exists public.request_crm (
  request_id uuid primary key references public.requests(id) on delete cascade,
  deal_amount numeric(12, 2),          -- сумма сделки
  commission_percent numeric(5, 2),    -- ваш процент
  commission_paid boolean not null default false,
  commission_paid_at timestamptz,
  admin_note text,                     -- заметка, видна только вам
  last_reminded_at timestamptz,        -- когда последний раз напоминали
  updated_at timestamptz not null default now()
);
alter table public.request_crm enable row level security;
revoke all on public.request_crm from anon;
grant select, insert, update, delete on public.request_crm to authenticated;

drop policy if exists "request_crm: admin only" on public.request_crm;
create policy "request_crm: admin only"
on public.request_crm for all to authenticated
using (public.is_current_user_admin())
with check (public.is_current_user_admin());

-- 2. Администратор может менять статус любой заявки (перетаскивание в CRM).
drop policy if exists "requests: admin update" on public.requests;
create policy "requests: admin update"
on public.requests for update to authenticated
using (public.is_current_user_admin())
with check (public.is_current_user_admin());
