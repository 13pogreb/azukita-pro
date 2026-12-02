-- CRM в кабинете специалиста: свои клиенты, суммы, предоплаты, заметки.
-- Выполнить один раз: Supabase → SQL Editor → New query → вставить → Run.
-- Скрипт можно запускать повторно.

-- Одна строка = один клиент/заказ в CRM специалиста.
-- request_id заполнен, если клиент пришёл заявкой с сайта; пустой, если специалист добавил его сам.
create table if not exists public.specialist_crm (
  id uuid primary key default gen_random_uuid(),
  specialist_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  request_id uuid references public.requests(id) on delete set null,
  client_name text not null default '',
  client_phone text,
  event_title text,                      -- что за событие: свадьба, корпоратив...
  event_at timestamptz,                  -- дата и время события
  amount numeric(12, 2),                 -- сумма заказа
  prepayment numeric(12, 2),             -- внесённая предоплата
  note text,                             -- заметка, видна только специалисту
  stage text not null default 'new'
    check (stage in ('new', 'confirmed', 'prepaid', 'done', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Одна заявка с сайта — не больше одной строки у специалиста
create unique index if not exists specialist_crm_request_unique
  on public.specialist_crm (specialist_id, request_id)
  where request_id is not null;
create index if not exists specialist_crm_specialist_idx
  on public.specialist_crm (specialist_id, event_at);

alter table public.specialist_crm enable row level security;
revoke all on public.specialist_crm from anon;
grant select, insert, update, delete on public.specialist_crm to authenticated;

-- Специалист видит и меняет только свои строки
drop policy if exists "specialist_crm: owner" on public.specialist_crm;
create policy "specialist_crm: owner"
on public.specialist_crm for all to authenticated
using (specialist_id = auth.uid())
with check (
  specialist_id = auth.uid()
  and (
    request_id is null
    or exists (
      select 1 from public.requests r
      where r.id = specialist_crm.request_id and r.specialist_id = auth.uid()
    )
  )
);

-- Администратор может смотреть (для поддержки)
drop policy if exists "specialist_crm: admin read" on public.specialist_crm;
create policy "specialist_crm: admin read"
on public.specialist_crm for select to authenticated
using (public.is_current_user_admin());

-- updated_at обновляется сам
create or replace function public.specialist_crm_touch()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists specialist_crm_touch on public.specialist_crm;
create trigger specialist_crm_touch
before update on public.specialist_crm
for each row execute function public.specialist_crm_touch();
