-- Заявки: предложение другой даты/цены, причина отказа, сумма сделки от специалиста.
-- Выполнить один раз: Supabase → SQL Editor → New query → вставить → Run.
-- Скрипт можно запускать повторно.

alter table public.requests
  add column if not exists proposed_date date,          -- другая дата, которую предложил специалист
  add column if not exists proposed_price text,         -- другая цена, которую предложил специалист
  add column if not exists proposal_note text,          -- комментарий к предложению
  add column if not exists reject_reason text,          -- причина отказа
  add column if not exists deal_amount numeric(12, 2);  -- сумма сделки, указывает специалист при «Выполнена»
