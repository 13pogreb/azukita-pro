-- Закрываем доступ к сообщениям, заявкам и акциям.
-- Выполнить один раз: Supabase → SQL Editor → New query → вставить → Run.

-- 1. Сообщения: видят только клиент и специалист этой заявки, плюс администратор.
alter table public.messages enable row level security;

drop policy if exists "messages: participants and admin read" on public.messages;
create policy "messages: participants and admin read"
on public.messages for select to authenticated
using (
  public.is_current_user_admin()
  or exists (
    select 1 from public.requests r
    where r.id = messages.request_id
      and auth.uid() in (r.client_id, r.specialist_id)
  )
);

drop policy if exists "messages: participants send" on public.messages;
create policy "messages: participants send"
on public.messages for insert to authenticated
with check (
  sender_id = auth.uid()
  and exists (
    select 1 from public.requests r
    where r.id = messages.request_id
      and auth.uid() in (r.client_id, r.specialist_id)
  )
);

drop policy if exists "messages: admin delete" on public.messages;
create policy "messages: admin delete"
on public.messages for delete to authenticated
using (public.is_current_user_admin());

-- 2. Заявки: раньше любой вошедший пользователь видел ВСЕ заявки (с телефонами).
--    Остаются политики «свои заявки» и «админ видит все».
drop policy if exists "Authenticated users can view requests" on public.requests;

-- 3. Акции: видят все, менять может только администратор.
alter table public.promos enable row level security;

drop policy if exists "promos: public read" on public.promos;
create policy "promos: public read"
on public.promos for select
using (true);

drop policy if exists "promos: admin write" on public.promos;
create policy "promos: admin write"
on public.promos for all to authenticated
using (public.is_current_user_admin())
with check (public.is_current_user_admin());
