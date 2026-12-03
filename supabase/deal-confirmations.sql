-- Клиент подтверждает сделку: после даты мероприятия сайт спрашивает клиента
-- «Мероприятие состоялось? Какую итоговую сумму выставил специалист?» и сразу предлагает оставить отзыв.
-- Если специалист отменил или отклонил заявку, а клиент отвечает «состоялось», заявка
-- попадает в админку (CRM) с пометкой ⚠. Так специалисту невыгодно отменять заказ, чтобы не платить комиссию.
--
-- Выполнить один раз: Supabase → SQL Editor → New query → вставить → Run.
-- Скрипт можно запускать повторно.

-- 1. Ответы клиентов ----------------------------------------------------------------
create table if not exists public.deal_confirmations (
  request_id uuid primary key references public.requests(id) on delete cascade,
  client_id uuid not null references auth.users(id) on delete cascade,
  specialist_id uuid not null references auth.users(id) on delete cascade,
  happened boolean not null,
  amount numeric(12, 2) check (amount is null or (amount >= 0 and amount < 10000000)),
  status_at_answer text,          -- статус заявки в момент ответа
  created_at timestamptz not null default now()
);
alter table public.deal_confirmations enable row level security;
revoke all on public.deal_confirmations from anon, authenticated;
grant select on public.deal_confirmations to authenticated;

-- Видят: сам клиент и администратор. Специалист не видит, что ответил клиент.
drop policy if exists "deal_confirmations: read" on public.deal_confirmations;
create policy "deal_confirmations: read"
on public.deal_confirmations for select to authenticated
using (client_id = auth.uid() or public.is_current_user_admin());

-- 2. Ответить может только клиент заявки и только после даты мероприятия -----------------
create or replace function public.confirm_deal(p_request uuid, p_happened boolean, p_amount numeric default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.requests%rowtype;
begin
  select * into r from public.requests where id = p_request;
  if not found or r.client_id is distinct from auth.uid() then
    raise exception 'NOT_YOUR_REQUEST';
  end if;
  if r.event_date is null or r.event_date >= current_date then
    raise exception 'EVENT_NOT_PASSED';
  end if;
  if p_amount is not null and (p_amount < 0 or p_amount >= 10000000) then
    raise exception 'BAD_AMOUNT';
  end if;

  insert into public.deal_confirmations (request_id, client_id, specialist_id, happened, amount, status_at_answer)
  values (r.id, r.client_id, r.specialist_id, p_happened, case when p_happened then p_amount end, r.status)
  on conflict (request_id) do update
    set happened = excluded.happened,
        amount = excluded.amount,
        status_at_answer = excluded.status_at_answer,
        created_at = now();
end;
$$;
revoke all on function public.confirm_deal(uuid, boolean, numeric) from public, anon;
grant execute on function public.confirm_deal(uuid, boolean, numeric) to authenticated;

-- 3. Кому уже отправили вопрос в Telegram (чтобы не спрашивать дважды) -------------------
create table if not exists public.deal_check_sent (
  request_id uuid primary key references public.requests(id) on delete cascade,
  sent_at timestamptz not null default now()
);
alter table public.deal_check_sent enable row level security;
revoke all on public.deal_check_sent from anon, authenticated;
-- Пишет только сервер (секретный ключ), политик для пользователей нет.

-- 4. Отзыв можно оставить и после подтверждения клиентом, даже если специалист отменил заявку --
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
         and (
           r.status = 'completed'
           or exists (
             select 1 from public.deal_confirmations d
              where d.request_id = r.id and d.happened
           )
         )
    )
  );
