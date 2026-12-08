-- Заявки «Под ключ» с главной страницы (включая гостевые заявки без регистрации).
-- Выполнить один раз: Supabase → SQL Editor → New query → вставить → Run.
-- RLS таблицы public.requests НЕ ослабляется: гостевые заявки записываются только
-- через серверный маршрут /api/turnkey-request с использованием service_role.

alter table public.requests alter column client_id drop not null;
alter table public.messages alter column receiver_id drop not null;
