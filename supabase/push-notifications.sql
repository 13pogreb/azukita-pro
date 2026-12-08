-- Push-уведомления на телефон и компьютер (через приложение AZUKITA / браузер).
-- Выполнить один раз: Supabase → SQL Editor → New query → вставить → Run.

-- Один человек может включить уведомления на нескольких устройствах,
-- поэтому строка на каждое устройство (endpoint уникален).
-- Таблица закрыта: читать и менять её может только сервер сайта (секретный ключ).
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  last_notified_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_id_idx on public.push_subscriptions(user_id);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;
