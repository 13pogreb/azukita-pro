-- Включает живые обновления (Supabase Realtime) для таблицы сообщений чата.
-- Realtime учитывает RLS: каждый получает только те сообщения, которые ему разрешено читать.
alter publication supabase_realtime add table public.messages;
