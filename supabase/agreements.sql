-- Соглашение клиента со специалистом на сайте.
--
-- Как работает:
--   • Специалист сам решает, пользоваться ли соглашением: в кабинете включает его и пишет свой текст
--     (условия предоплаты, отмены, переноса и т. д.). Можно взять готовый образец и поправить.
--   • В принятой заявке специалист нажимает «Отправить соглашение»: к его тексту добавляются дата,
--     город и цена из заявки. Отправляя, специалист подписывает соглашение.
--   • Клиент читает, вводит своё имя и нажимает «Подписываю». После подписи клиента текст изменить нельзя.
--   • Сайт хранит, кто и когда подписал. Соглашение можно открыть и распечатать (или сохранить в PDF).
--
-- Выполнить один раз: Supabase → SQL Editor → New query → вставить → Run.
-- Скрипт можно запускать повторно.

-- 1. Шаблон специалиста ---------------------------------------------------------------
create table if not exists public.agreement_templates (
  specialist_id uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  enabled boolean not null default false,
  body text not null default '' check (char_length(body) <= 20000),
  updated_at timestamptz not null default now()
);
alter table public.agreement_templates enable row level security;
revoke all on public.agreement_templates from anon, authenticated;
grant select, insert, update on public.agreement_templates to authenticated;

drop policy if exists "agreement_templates: owner" on public.agreement_templates;
create policy "agreement_templates: owner"
on public.agreement_templates for all to authenticated
using (specialist_id = auth.uid())
with check (specialist_id = auth.uid());

-- 2. Соглашение по заявке -------------------------------------------------------------
create table if not exists public.request_agreements (
  request_id uuid primary key references public.requests(id) on delete cascade,
  specialist_id uuid not null references auth.users(id) on delete cascade,
  client_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) <= 30000),
  specialist_signed_at timestamptz not null default now(),
  client_signed_at timestamptz,
  client_sign_name text check (client_sign_name is null or char_length(client_sign_name) <= 200),
  created_at timestamptz not null default now()
);
alter table public.request_agreements enable row level security;
revoke all on public.request_agreements from anon, authenticated;
grant select on public.request_agreements to authenticated;

drop policy if exists "request_agreements: participants" on public.request_agreements;
create policy "request_agreements: participants"
on public.request_agreements for select to authenticated
using (client_id = auth.uid() or specialist_id = auth.uid() or public.is_current_user_admin());

-- Специалист отправляет (и этим подписывает) соглашение. Пока клиент не подписал, можно отправить заново.
create or replace function public.send_agreement(p_request uuid, p_body text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.requests%rowtype;
begin
  select * into r from public.requests where id = p_request;
  if not found or r.specialist_id is distinct from auth.uid() then
    raise exception 'NOT_YOUR_REQUEST';
  end if;
  if r.client_id is null then
    raise exception 'NO_CLIENT_ACCOUNT';
  end if;
  if r.status in ('cancelled', 'rejected') then
    raise exception 'REQUEST_CLOSED';
  end if;
  if coalesce(trim(p_body), '') = '' then
    raise exception 'EMPTY_BODY';
  end if;
  if exists (select 1 from public.request_agreements a where a.request_id = r.id and a.client_signed_at is not null) then
    raise exception 'ALREADY_SIGNED';
  end if;

  insert into public.request_agreements (request_id, specialist_id, client_id, body)
  values (r.id, r.specialist_id, r.client_id, p_body)
  on conflict (request_id) do update
    set body = excluded.body,
        specialist_signed_at = now(),
        created_at = now();
end;
$$;
revoke all on function public.send_agreement(uuid, text) from public, anon;
grant execute on function public.send_agreement(uuid, text) to authenticated;

-- Клиент подписывает. Подпись окончательная.
create or replace function public.sign_agreement(p_request uuid, p_name text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(trim(p_name), '') = '' then
    raise exception 'EMPTY_NAME';
  end if;
  update public.request_agreements
     set client_signed_at = now(),
         client_sign_name = left(trim(p_name), 200)
   where request_id = p_request
     and client_id = auth.uid()
     and client_signed_at is null;
  if not found then
    raise exception 'NOTHING_TO_SIGN';
  end if;
end;
$$;
revoke all on function public.sign_agreement(uuid, text) from public, anon;
grant execute on function public.sign_agreement(uuid, text) to authenticated;
