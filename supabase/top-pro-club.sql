-- Топ и клуб AZUKITA PRO.
--
-- Выполнить один раз: Supabase → SQL Editor → New query → вставить весь файл → Run.
-- Скрипт можно запускать повторно, он ничего не удаляет.
-- Нужно, чтобы уже были запущены profile-moderation.sql и quick-tenders.sql.
--
-- Что появляется:
--   1. memberships — у кого Топ и PRO и до какого числа (Топ сам заканчивается в эту дату).
--   2. club_settings — ссылка на закрытый Telegram клуба (видят только PRO и админ).
--   3. profile_events — просмотры анкеты и клики «Написать» для статистики.
--   4. Закрытые проекты: тендеры с пометкой «только PRO».
--   5. Ранний доступ к тендерам на 24 часа для Топ и PRO.
--   6. Каталог участников клуба с контактами и запросы на сотрудничество.

-- 1. Статусы Топ и PRO --------------------------------------------------------
create table if not exists public.memberships (
  specialist_id uuid primary key references public.profiles(id) on delete cascade,
  top_until timestamptz,                -- Топ действует до этой даты
  top_plan text check (top_plan in ('month', 'year', 'other')),
  pro_since timestamptz,                -- когда пригласили в PRO
  pro_until timestamptz,                -- PRO действует до этой даты (первый год бесплатно)
  pro_number integer unique,            -- номер участника клуба на карте
  updated_at timestamptz not null default now()
);

create sequence if not exists public.pro_member_number_seq start 1;

alter table public.memberships enable row level security;
revoke all on public.memberships from anon, authenticated;
grant select on public.memberships to anon, authenticated;

-- Плашки видны всем (каталог, анкета). Менять может только администратор через функции ниже.
drop policy if exists "memberships: public read" on public.memberships;
create policy "memberships: public read" on public.memberships for select using (true);

create or replace function public.is_pro_member(p_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.memberships m where m.specialist_id = p_id and m.pro_until > now());
$$;

-- Топ: купленный Топ или PRO (в PRO Топ входит бесплатно)
create or replace function public.is_top_member(p_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.memberships m
    where m.specialist_id = p_id and (m.top_until > now() or m.pro_until > now())
  );
$$;

grant execute on function public.is_pro_member(uuid), public.is_top_member(uuid) to anon, authenticated;

-- Включить / продлить / снять Топ. p_until = null — снять.
create or replace function public.admin_set_top(p_id uuid, p_until timestamptz, p_plan text default null)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_current_user_admin() then raise exception 'Только для администратора'; end if;
  insert into public.memberships (specialist_id, top_until, top_plan, updated_at)
  values (p_id, p_until, case when p_until is null then null else p_plan end, now())
  on conflict (specialist_id) do update
    set top_until = excluded.top_until, top_plan = excluded.top_plan, updated_at = now();
end $$;

-- Пригласить в PRO / продлить / исключить. p_until = null — исключить из клуба.
-- Номер участника выдаётся один раз и остаётся за человеком.
create or replace function public.admin_set_pro(p_id uuid, p_until timestamptz)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_current_user_admin() then raise exception 'Только для администратора'; end if;
  if p_until is not null and not exists (
    select 1 from public.profiles where id = p_id and role = 'specialist'
  ) then
    raise exception 'В PRO можно пригласить только специалиста';
  end if;

  if p_until is null then
    update public.memberships set pro_until = null, updated_at = now() where specialist_id = p_id;
    return;
  end if;

  insert into public.memberships (specialist_id) values (p_id) on conflict (specialist_id) do nothing;
  update public.memberships m
     set pro_since  = case when m.pro_until is null or m.pro_until < now() then now() else coalesce(m.pro_since, now()) end,
         pro_until  = p_until,
         pro_number = coalesce(m.pro_number, nextval('public.pro_member_number_seq')::int),
         updated_at = now()
   where m.specialist_id = p_id;
end $$;

revoke all on function public.admin_set_top(uuid, timestamptz, text), public.admin_set_pro(uuid, timestamptz) from public, anon;
grant execute on function public.admin_set_top(uuid, timestamptz, text), public.admin_set_pro(uuid, timestamptz) to authenticated;

-- Перенос старого флажка «Топ»: кому админ раньше включил Топ, тот остаётся в Топе ещё на месяц.
insert into public.memberships (specialist_id, top_until, top_plan)
select p.id, now() + interval '1 month', 'other'
from public.profiles p
where p.is_top is true and p.role = 'specialist'
on conflict (specialist_id) do nothing;

-- 2. Настройки клуба (ссылка на закрытый Telegram) ---------------------------
create table if not exists public.club_settings (
  id boolean primary key default true check (id),
  telegram_url text,
  updated_at timestamptz not null default now()
);
insert into public.club_settings (id) values (true) on conflict (id) do nothing;

alter table public.club_settings enable row level security;
revoke all on public.club_settings from anon, authenticated;
grant select, update on public.club_settings to authenticated;

drop policy if exists "club_settings: pro and admin read" on public.club_settings;
create policy "club_settings: pro and admin read" on public.club_settings for select to authenticated
using (public.is_pro_member(auth.uid()) or public.is_current_user_admin());

drop policy if exists "club_settings: admin update" on public.club_settings;
create policy "club_settings: admin update" on public.club_settings for update to authenticated
using (public.is_current_user_admin()) with check (public.is_current_user_admin());

-- 3. Статистика анкеты --------------------------------------------------------
create table if not exists public.profile_events (
  id bigint generated always as identity primary key,
  specialist_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('view', 'contact')),
  visitor_id uuid,
  created_at timestamptz not null default now()
);
create index if not exists profile_events_specialist_idx on public.profile_events (specialist_id, kind, created_at desc);

alter table public.profile_events enable row level security;
revoke all on public.profile_events from anon, authenticated;
-- Напрямую таблицу никто не читает: запись через track_profile_event, цифры через my_profile_stats.

create or replace function public.track_profile_event(p_specialist uuid, p_kind text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if p_kind not in ('view', 'contact') then return; end if;
  if auth.uid() is not null and auth.uid() = p_specialist then return; end if; -- свои просмотры не считаем
  if not exists (
    select 1 from public.profiles
    where id = p_specialist and role = 'specialist' and moderation_status = 'approved'
  ) then
    return;
  end if;
  -- Один и тот же вошедший посетитель считается не чаще раза в 30 минут
  if auth.uid() is not null and exists (
    select 1 from public.profile_events
    where specialist_id = p_specialist and kind = p_kind and visitor_id = auth.uid()
      and created_at > now() - interval '30 minutes'
  ) then
    return;
  end if;
  insert into public.profile_events (specialist_id, kind, visitor_id) values (p_specialist, p_kind, auth.uid());
end $$;
revoke all on function public.track_profile_event(uuid, text) from public;
grant execute on function public.track_profile_event(uuid, text) to anon, authenticated;

-- Цифры для кабинета: просмотры, клики «Написать», заявки за 7 / 30 / 365 дней.
-- Доступно участникам Топ и PRO (и администратору). Данные копятся для всех,
-- поэтому после покупки Топа специалист сразу видит и прошлые месяцы.
create or replace function public.my_profile_stats()
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  v_id uuid := auth.uid();
  v jsonb;
begin
  if v_id is null then raise exception 'Войдите в кабинет'; end if;
  if not (public.is_top_member(v_id) or public.is_current_user_admin()) then
    raise exception 'Статистика доступна участникам Топ и PRO';
  end if;
  select jsonb_build_object(
    'views_7',     count(*) filter (where kind = 'view'    and created_at > now() - interval '7 days'),
    'views_30',    count(*) filter (where kind = 'view'    and created_at > now() - interval '30 days'),
    'views_365',   count(*) filter (where kind = 'view'    and created_at > now() - interval '365 days'),
    'contacts_7',  count(*) filter (where kind = 'contact' and created_at > now() - interval '7 days'),
    'contacts_30', count(*) filter (where kind = 'contact' and created_at > now() - interval '30 days'),
    'contacts_365',count(*) filter (where kind = 'contact' and created_at > now() - interval '365 days')
  ) into v
  from public.profile_events where specialist_id = v_id and created_at > now() - interval '365 days';

  select v || jsonb_build_object(
    'requests_7',   count(*) filter (where created_at > now() - interval '7 days'),
    'requests_30',  count(*) filter (where created_at > now() - interval '30 days'),
    'requests_365', count(*)
  ) into v
  from public.requests where specialist_id = v_id and created_at > now() - interval '365 days';

  return v;
end $$;
revoke all on function public.my_profile_stats() from public, anon;
grant execute on function public.my_profile_stats() to authenticated;

-- 4–5. Тендеры: закрытые проекты и ранний доступ -----------------------------
alter table public.quick_tenders add column if not exists pro_only boolean not null default false;

-- Может ли текущий специалист видеть открытый тендер и откликаться на него:
--   • закрытый проект («только PRO») — любой одобренный специалист-участник PRO, без привязки к категории;
--   • обычный тендер — специалист этой категории; первые 24 часа только Топ и PRO.
--     Исключения, чтобы клиент не ждал: мероприятие в ближайшие 3 дня или в категории нет ни одного Топ/PRO.
create or replace function public.quick_tender_open_for_me(
  p_category text, p_created_at timestamptz, p_event_date date, p_pro_only boolean
)
returns boolean
language plpgsql stable security definer set search_path = public
as $$
declare
  v_id uuid := auth.uid();
begin
  if v_id is null then return false; end if;
  if p_pro_only then
    return public.is_pro_member(v_id) and exists (
      select 1 from public.profiles p
      where p.id = v_id and p.role = 'specialist' and p.moderation_status = 'approved' and coalesce(p.is_active, true)
    );
  end if;
  if not public.quick_tender_is_specialist_for(p_category) then return false; end if;
  if p_created_at <= now() - interval '24 hours' then return true; end if;
  if p_event_date <= current_date + 3 then return true; end if;
  if public.is_top_member(v_id) then return true; end if;
  -- В категории нет ни одного Топ/PRO — ранний доступ некому давать
  return not exists (
    select 1
    from public.profiles p
    join public.memberships m on m.specialist_id = p.id
    where p.role = 'specialist' and p.moderation_status = 'approved' and coalesce(p.is_active, true)
      and (m.top_until > now() or m.pro_until > now())
      and exists (select 1 from unnest(string_to_array(coalesce(p.category, ''), ',')) c where trim(c) = p_category)
  );
end $$;
revoke all on function public.quick_tender_open_for_me(text, timestamptz, date, boolean) from public, anon;
grant execute on function public.quick_tender_open_for_me(text, timestamptz, date, boolean) to authenticated;

drop policy if exists "quick_tenders: read" on public.quick_tenders;
create policy "quick_tenders: read"
on public.quick_tenders for select to authenticated
using (
  client_id = auth.uid()
  or public.is_current_user_admin()
  or (status = 'open' and expires_at > now()
      and public.quick_tender_open_for_me(category, created_at, event_date, pro_only))
  or exists (
    select 1 from public.quick_tender_bids b
    where b.tender_id = quick_tenders.id and b.specialist_id = auth.uid()
  )
);

-- Отклик: те же правила видимости (функция из quick-tenders.sql, изменена одна проверка)
create or replace function public.quick_tender_bid(p_tender_id uuid, p_price numeric, p_pitch text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_t public.quick_tenders%rowtype;
  v_id uuid;
  v_price numeric := round(coalesce(p_price, 0), 2);
begin
  if auth.uid() is null then raise exception 'Войдите, чтобы откликнуться'; end if;
  select * into v_t from public.quick_tenders where id = p_tender_id for update;
  if not found then raise exception 'Тендер не найден'; end if;
  if v_t.status <> 'open' or v_t.expires_at <= now() then raise exception 'Тендер уже закрыт'; end if;
  if v_t.client_id = auth.uid() then raise exception 'Нельзя откликнуться на свой тендер'; end if;
  if not public.quick_tender_open_for_me(v_t.category, v_t.created_at, v_t.event_date, v_t.pro_only) then
    if v_t.pro_only then
      raise exception 'Это закрытый проект: откликаться могут только участники AZUKITA PRO';
    end if;
    raise exception 'Откликаться могут только специалисты категории «%»', v_t.category;
  end if;
  if v_price < v_t.min_price_threshold then
    raise exception 'Цена не может быть ниже % €', v_t.min_price_threshold;
  end if;
  if v_price > v_t.budget * 3 then raise exception 'Проверьте цену: она намного выше бюджета клиента'; end if;
  if char_length(trim(coalesce(p_pitch, ''))) = 0 then raise exception 'Напишите пару слов клиенту'; end if;
  if char_length(p_pitch) > 600 then raise exception 'Сообщение слишком длинное (максимум 600 символов)'; end if;

  insert into public.quick_tender_bids (tender_id, specialist_id, price, pitch)
  values (p_tender_id, auth.uid(), v_price, trim(p_pitch))
  on conflict (tender_id, specialist_id)
  do update set price = excluded.price, pitch = excluded.pitch
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.quick_tender_bid(uuid, numeric, text) from public, anon;
grant execute on function public.quick_tender_bid(uuid, numeric, text) to authenticated;

-- Админ помечает тендер как закрытый проект (или снимает пометку)
create or replace function public.admin_set_tender_pro_only(p_tender_id uuid, p_pro_only boolean)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_current_user_admin() then raise exception 'Только для администратора'; end if;
  update public.quick_tenders set pro_only = coalesce(p_pro_only, false) where id = p_tender_id;
end $$;
revoke all on function public.admin_set_tender_pro_only(uuid, boolean) from public, anon;
grant execute on function public.admin_set_tender_pro_only(uuid, boolean) to authenticated;

-- 6. Участники клуба и сотрудничество ----------------------------------------

-- Каталог участников с контактами: открыт только участникам PRO и администратору
create or replace function public.pro_members()
returns table (
  id uuid, full_name text, category text, location text, avatar_url text,
  phone text, email text, pro_number integer, pro_since timestamptz
)
language plpgsql stable security definer set search_path = public
as $$
begin
  if not (public.is_pro_member(auth.uid()) or public.is_current_user_admin()) then
    raise exception 'Каталог участников открыт только для AZUKITA PRO';
  end if;
  return query
    select p.id, p.full_name, p.category, p.location, p.avatar_url, p.phone, p.email, m.pro_number, m.pro_since
    from public.memberships m
    join public.profiles p on p.id = m.specialist_id
    where m.pro_until > now() and coalesce(p.is_active, true)
    order by m.pro_number nulls last;
end $$;
revoke all on function public.pro_members() from public, anon;
grant execute on function public.pro_members() to authenticated;

create table if not exists public.pro_collab_requests (
  id uuid primary key default gen_random_uuid(),
  from_id uuid not null references public.profiles(id) on delete cascade,
  to_id uuid not null references public.profiles(id) on delete cascade,
  message text not null check (char_length(message) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists pro_collab_requests_to_idx on public.pro_collab_requests (to_id, created_at desc);
create index if not exists pro_collab_requests_from_idx on public.pro_collab_requests (from_id, created_at desc);

alter table public.pro_collab_requests enable row level security;
revoke all on public.pro_collab_requests from anon, authenticated;
grant select on public.pro_collab_requests to authenticated;

drop policy if exists "pro_collab_requests: participants read" on public.pro_collab_requests;
create policy "pro_collab_requests: participants read" on public.pro_collab_requests for select to authenticated
using (from_id = auth.uid() or to_id = auth.uid() or public.is_current_user_admin());

create or replace function public.pro_collab_send(p_to uuid, p_message text)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_id uuid;
begin
  if not public.is_pro_member(auth.uid()) then raise exception 'Предлагать сотрудничество могут только участники PRO'; end if;
  if not public.is_pro_member(p_to) then raise exception 'Этот специалист сейчас не в клубе'; end if;
  if p_to = auth.uid() then raise exception 'Нельзя отправить предложение самому себе'; end if;
  if char_length(trim(coalesce(p_message, ''))) < 5 then raise exception 'Опишите, что вы предлагаете'; end if;
  if char_length(p_message) > 1000 then raise exception 'Сообщение слишком длинное (максимум 1000 символов)'; end if;
  if (select count(*) from public.pro_collab_requests
      where from_id = auth.uid() and created_at > now() - interval '1 day') >= 20 then
    raise exception 'Не больше 20 предложений в день';
  end if;
  insert into public.pro_collab_requests (from_id, to_id, message)
  values (auth.uid(), p_to, trim(p_message))
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.pro_collab_send(uuid, text) from public, anon;
grant execute on function public.pro_collab_send(uuid, text) to authenticated;

-- Проверка (должно вернуть строки без ошибок):
--   select * from public.memberships;
--   select * from public.club_settings;
