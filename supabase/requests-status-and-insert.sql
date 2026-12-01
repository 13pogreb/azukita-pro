-- Заявки: исправление ошибки отправки и запрет заявок от гостей.
-- Выполнить один раз: Supabase → SQL Editor → New query → вставить → Run.

-- 1. В базе оставалась старая проверка статуса (pending/accepted/rejected/completed),
--    а сайт работает со статусами new/review/accepted/awaiting_payment/paid/completed/cancelled.
--    Из-за этого любая новая заявка (status = 'new') отклонялась.
alter table public.requests drop constraint if exists requests_status_check;
alter table public.requests
  add constraint requests_status_check
  check (status in (
    'new', 'review', 'accepted', 'awaiting_payment', 'paid', 'completed', 'cancelled',
    'pending', 'rejected' -- старые значения, на случай старых записей
  ));
alter table public.requests alter column status set default 'new';

-- 2. Заявку может оставить только вошедший пользователь и только от своего имени.
drop policy if exists "Enable insert for all users" on public.requests;
drop policy if exists "Anyone can create a request" on public.requests;
drop policy if exists "requests: signed-in users create own" on public.requests;
create policy "requests: signed-in users create own"
on public.requests for insert to authenticated
with check (client_id = auth.uid());
