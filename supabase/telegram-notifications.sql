-- Уведомления о новых сообщениях в Telegram.
-- Выполнить один раз: Supabase → SQL Editor → New query → вставить → Run.

-- 1. Кто к какому Telegram-чату привязан.
--    Таблица закрыта: читать и менять её может только сервер сайта (секретный ключ).
create table if not exists public.telegram_links (
  user_id uuid primary key references auth.users(id) on delete cascade,
  chat_id bigint not null unique,
  last_notified_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.telegram_links enable row level security;
revoke all on public.telegram_links from anon, authenticated;

-- 2. Одноразовые коды для привязки (живут 1 час).
create table if not exists public.telegram_link_tokens (
  token text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.telegram_link_tokens enable row level security;
revoke all on public.telegram_link_tokens from anon, authenticated;
