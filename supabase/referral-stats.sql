-- Статистика реферальных ссылок для админки: кто сколько переходов и клиентов привёл.
-- Нужен уже запущенный supabase/referrals.sql.
--
-- Выполнить один раз: Supabase → SQL Editor → New query → вставить → Run.
-- Скрипт можно запускать повторно.

-- 1. Переходы по ссылкам /r/<id> --------------------------------------------------------
create table if not exists public.referral_clicks (
  id bigint generated always as identity primary key,
  specialist_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists referral_clicks_specialist_idx on public.referral_clicks (specialist_id, created_at);
alter table public.referral_clicks enable row level security;
revoke all on public.referral_clicks from anon, authenticated;
-- Читать напрямую не может никто, только через admin_referral_stats()

-- Записать переход (вызывает сайт, когда открывают ссылку). Только для настоящих специалистов.
create or replace function public.track_referral_click(p_specialist uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from public.profiles p where p.id = p_specialist and p.role = 'specialist') then
    insert into public.referral_clicks (specialist_id) values (p_specialist);
  end if;
end;
$$;
revoke all on function public.track_referral_click(uuid) from public;
grant execute on function public.track_referral_click(uuid) to anon, authenticated;

-- 2. Сводка для администратора --------------------------------------------------------------
drop function if exists public.admin_referral_stats();
create function public.admin_referral_stats()
returns table (
  specialist_id uuid,
  full_name text,
  category text,
  clicks bigint,
  clicks_30d bigint,
  clients bigint,
  clients_30d bigint,
  requests bigint,
  completed bigint,
  turnover numeric,
  last_client_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_current_user_admin() then
    raise exception 'ADMIN_ONLY';
  end if;
  return query
  with c as (
    select rc.specialist_id,
           count(*) as clicks,
           count(*) filter (where rc.created_at > now() - interval '30 days') as clicks_30d
    from public.referral_clicks rc group by rc.specialist_id
  ), r as (
    select rf.specialist_id,
           count(*) as clients,
           count(*) filter (where rf.created_at > now() - interval '30 days') as clients_30d,
           max(rf.created_at) as last_client_at
    from public.referrals rf group by rf.specialist_id
  ), q as (
    select rf.specialist_id,
           count(rq.id) as requests,
           count(rq.id) filter (where rq.status = 'completed') as completed,
           coalesce(sum(rq.deal_amount) filter (where rq.status = 'completed'), 0) as turnover
    from public.referrals rf
    join public.requests rq on rq.client_id = rf.client_id and rq.specialist_id = rf.specialist_id
    group by rf.specialist_id
  )
  select p.id, p.full_name, p.category,
         coalesce(c.clicks, 0), coalesce(c.clicks_30d, 0),
         coalesce(r.clients, 0), coalesce(r.clients_30d, 0),
         coalesce(q.requests, 0), coalesce(q.completed, 0), coalesce(q.turnover, 0),
         r.last_client_at
  from public.profiles p
  left join c on c.specialist_id = p.id
  left join r on r.specialist_id = p.id
  left join q on q.specialist_id = p.id
  where c.specialist_id is not null or r.specialist_id is not null
  order by coalesce(r.clients, 0) desc, coalesce(c.clicks, 0) desc;
end;
$$;
revoke all on function public.admin_referral_stats() from public, anon;
grant execute on function public.admin_referral_stats() to authenticated;
