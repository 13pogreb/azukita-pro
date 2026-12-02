-- Программа лояльности: клиент копит баллы у специалиста и тратит их у него же.
-- 1 балл = 1 €. Специалист сам включает программу и выбирает процент: 1, 3, 5, 10 или 20%.
--
-- Как работает:
--   • Баллы начисляются, когда специалист отмечает заявку «Выполнена»:
--     процент × (цена заказа − скидка баллами). Если заказ вернули из «Выполнена», баллы снимаются.
--   • Клиент списывает баллы в активной заявке у того же специалиста (не больше суммы заказа).
--     Если заявку отменили или отклонили, списанные баллы возвращаются.
--   • Скидку оплачивает специалист. Комиссия сайта считается от суммы после скидки.
--
-- Выполнить один раз: Supabase → SQL Editor → New query → вставить → Run.
-- Скрипт можно запускать повторно.

-- 1. Настройки программы у специалиста ------------------------------------------
create table if not exists public.loyalty_programs (
  specialist_id uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  enabled boolean not null default false,
  percent integer not null default 5 check (percent in (1, 3, 5, 10, 20)),
  updated_at timestamptz not null default now()
);
alter table public.loyalty_programs enable row level security;
revoke all on public.loyalty_programs from anon, authenticated;
grant select on public.loyalty_programs to anon, authenticated;
grant insert, update on public.loyalty_programs to authenticated;

-- Участвует ли специалист и с каким процентом — видно всем (значок на странице специалиста)
drop policy if exists "loyalty_programs: public read" on public.loyalty_programs;
create policy "loyalty_programs: public read"
on public.loyalty_programs for select
using (true);

-- Включать и менять может только сам специалист
create or replace function public.loyalty_is_specialist()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'specialist');
$$;
revoke all on function public.loyalty_is_specialist() from public, anon;
grant execute on function public.loyalty_is_specialist() to authenticated;

drop policy if exists "loyalty_programs: owner write" on public.loyalty_programs;
create policy "loyalty_programs: owner write"
on public.loyalty_programs for insert to authenticated
with check (
  specialist_id = auth.uid()
  and public.loyalty_is_specialist()
);
drop policy if exists "loyalty_programs: owner update" on public.loyalty_programs;
create policy "loyalty_programs: owner update"
on public.loyalty_programs for update to authenticated
using (specialist_id = auth.uid())
with check (specialist_id = auth.uid());

create or replace function public.loyalty_programs_touch()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists loyalty_programs_touch on public.loyalty_programs;
create trigger loyalty_programs_touch
before update on public.loyalty_programs
for each row execute function public.loyalty_programs_touch();

-- 2. Скидка баллами в заявке -----------------------------------------------------
alter table public.requests add column if not exists loyalty_discount numeric(12, 2) not null default 0;

-- 3. Движение баллов -------------------------------------------------------------
-- earn  — начисление за выполненный заказ (points > 0)
-- spend — списание в заявке (points < 0)
-- Баланс клиента у специалиста = сумма points.
create table if not exists public.loyalty_ledger (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references auth.users(id) on delete cascade,
  specialist_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid references public.requests(id) on delete cascade,
  kind text not null check (kind in ('earn', 'spend')),
  points numeric(12, 2) not null,
  percent integer,              -- процент на момент начисления
  base_amount numeric(12, 2),   -- от какой суммы начислено
  created_at timestamptz not null default now()
);
create unique index if not exists loyalty_ledger_request_kind
  on public.loyalty_ledger (request_id, kind) where request_id is not null;
create index if not exists loyalty_ledger_client_idx on public.loyalty_ledger (client_id, specialist_id);
create index if not exists loyalty_ledger_specialist_idx on public.loyalty_ledger (specialist_id, created_at desc);

alter table public.loyalty_ledger enable row level security;
revoke all on public.loyalty_ledger from anon, authenticated;
grant select on public.loyalty_ledger to authenticated;

-- Видят: сам клиент, его специалист и администратор. Менять напрямую не может никто —
-- только функции и триггеры ниже.
drop policy if exists "loyalty_ledger: participants and admin read" on public.loyalty_ledger;
create policy "loyalty_ledger: participants and admin read"
on public.loyalty_ledger for select to authenticated
using (
  client_id = auth.uid()
  or specialist_id = auth.uid()
  or public.is_current_user_admin()
);

-- 4. Вспомогательное -------------------------------------------------------------

-- Достаёт число из цены, записанной текстом: «1 500 €» → 1500, «250,50» → 250.50
create or replace function public.loyalty_parse_amount(p text)
returns numeric
language sql
immutable
as $$
  select nullif(
    substring(replace(regexp_replace(coalesce(p, ''), '\s', '', 'g'), ',', '.') from '[0-9]+(?:\.[0-9]+)?'),
    ''
  )::numeric;
$$;

-- Цена заказа: сначала цена специалиста, если её нет — бюджет клиента
create or replace function public.loyalty_order_amount(p_offered text, p_budget text)
returns numeric
language sql
immutable
as $$
  select coalesce(public.loyalty_parse_amount(p_offered), public.loyalty_parse_amount(p_budget));
$$;

-- Баланс клиента у специалиста
create or replace function public.loyalty_balance_of(p_client uuid, p_specialist uuid)
returns numeric
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(sum(points), 0) from public.loyalty_ledger
   where client_id = p_client and specialist_id = p_specialist;
$$;
revoke all on function public.loyalty_balance_of(uuid, uuid) from public, anon, authenticated;

-- 5. Защита: скидку в заявке меняет только функция списания --------------------
create or replace function public.requests_loyalty_guard()
returns trigger
language plpgsql
as $$
begin
  if new.loyalty_discount is distinct from old.loyalty_discount
     and coalesce(current_setting('azukita.loyalty', true), '') <> 'on' then
    new.loyalty_discount := old.loyalty_discount;
  end if;
  return new;
end $$;

drop trigger if exists requests_loyalty_guard on public.requests;
create trigger requests_loyalty_guard
before update on public.requests
for each row execute function public.requests_loyalty_guard();

create or replace function public.requests_loyalty_insert_guard()
returns trigger
language plpgsql
as $$
begin
  if coalesce(current_setting('azukita.loyalty', true), '') <> 'on' then
    new.loyalty_discount := 0;
  end if;
  return new;
end $$;

drop trigger if exists requests_loyalty_insert_guard on public.requests;
create trigger requests_loyalty_insert_guard
before insert on public.requests
for each row execute function public.requests_loyalty_insert_guard();

-- 6. Начисление и возврат при смене статуса ------------------------------------
create or replace function public.requests_loyalty_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pct integer;
  v_amount numeric;
  v_base numeric;
  v_points numeric;
begin
  if new.status is not distinct from old.status then
    return null;
  end if;

  -- Заказ выполнен → начисляем баллы (один раз на заявку)
  if new.status = 'completed' then
    select percent into v_pct from public.loyalty_programs
     where specialist_id = new.specialist_id and enabled;
    if v_pct is not null and new.client_id is not null and new.client_id <> new.specialist_id then
      v_amount := public.loyalty_order_amount(new.offered_price::text, new.budget::text);
      v_base := greatest(coalesce(v_amount, 0) - coalesce(new.loyalty_discount, 0), 0);
      v_points := round(v_base * v_pct / 100.0, 2);
      if v_points > 0 then
        insert into public.loyalty_ledger (client_id, specialist_id, request_id, kind, points, percent, base_amount)
        values (new.client_id, new.specialist_id, new.id, 'earn', v_points, v_pct, v_base)
        on conflict (request_id, kind) where request_id is not null do nothing;
      end if;
    end if;
  end if;

  -- Заказ вернули из «Выполнена» → снимаем начисленные за него баллы
  if old.status = 'completed' and new.status <> 'completed' then
    delete from public.loyalty_ledger where request_id = new.id and kind = 'earn';
  end if;

  -- Заявку отменили или отклонили → возвращаем списанные баллы
  if new.status in ('cancelled', 'rejected') and coalesce(new.loyalty_discount, 0) > 0 then
    delete from public.loyalty_ledger where request_id = new.id and kind = 'spend';
    perform set_config('azukita.loyalty', 'on', true);
    update public.requests set loyalty_discount = 0 where id = new.id;
    perform set_config('azukita.loyalty', 'off', true);
  end if;

  return null;
end $$;

drop trigger if exists requests_loyalty_status on public.requests;
create trigger requests_loyalty_status
after update of status on public.requests
for each row execute function public.requests_loyalty_status();

-- 7. Списание баллов клиентом -----------------------------------------------------
-- p_points = 0 — отменить списание и вернуть баллы на баланс.
-- Возвращает новую скидку по заявке.
create or replace function public.loyalty_apply(p_request_id uuid, p_points numeric)
returns numeric
language plpgsql
security definer
set search_path = public
as $$
declare
  v_r public.requests%rowtype;
  v_points numeric := round(coalesce(p_points, 0), 2);
  v_available numeric;
  v_amount numeric;
begin
  if auth.uid() is null then raise exception 'Войдите, чтобы списать баллы'; end if;
  select * into v_r from public.requests where id = p_request_id for update;
  if not found or v_r.client_id is distinct from auth.uid() then
    raise exception 'Заявка не найдена';
  end if;
  if v_r.status not in ('new', 'review', 'pending', 'accepted', 'awaiting_payment') then
    raise exception 'Баллы можно списать только в активной заявке, до оплаты и выполнения';
  end if;
  if v_points < 0 then raise exception 'Укажите, сколько баллов списать'; end if;

  -- Чтобы два списания одновременно не ушли в минус
  perform pg_advisory_xact_lock(hashtext(v_r.client_id::text || ':' || v_r.specialist_id::text));

  -- Доступно = текущий баланс + то, что уже списано в этой заявке
  v_available := public.loyalty_balance_of(v_r.client_id, v_r.specialist_id) + coalesce(v_r.loyalty_discount, 0);
  if v_points > v_available then
    raise exception 'У вас только % баллов у этого специалиста', v_available;
  end if;
  v_amount := public.loyalty_order_amount(v_r.offered_price::text, v_r.budget::text);
  if v_points > 0 and v_amount is not null and v_points > v_amount then
    raise exception 'Скидка не может быть больше суммы заказа (% €)', v_amount;
  end if;

  delete from public.loyalty_ledger where request_id = v_r.id and kind = 'spend';
  if v_points > 0 then
    insert into public.loyalty_ledger (client_id, specialist_id, request_id, kind, points)
    values (v_r.client_id, v_r.specialist_id, v_r.id, 'spend', -v_points);
  end if;

  perform set_config('azukita.loyalty', 'on', true);
  update public.requests set loyalty_discount = v_points, updated_at = now() where id = v_r.id;
  perform set_config('azukita.loyalty', 'off', true);

  return v_points;
end $$;
revoke all on function public.loyalty_apply(uuid, numeric) from public, anon;
grant execute on function public.loyalty_apply(uuid, numeric) to authenticated;

-- Проверка после запуска (должно вернуть две строки):
--   select table_name from information_schema.tables
--   where table_schema = 'public' and table_name like 'loyalty%';
