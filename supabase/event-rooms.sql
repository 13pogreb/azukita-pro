-- «Комната праздника»: общий кабинет клиента и специалиста (этап 1).
--
-- Как работает:
--   • Специалист открывает комнату для своего клиента: из принятой заявки или с нуля (название, дата, город).
--   • Клиенту уходит ссылка-приглашение /room/<код>. Если клиент ещё не на сайте, он регистрируется
--     по этой ссылке и становится «своим клиентом» специалиста (как по обычной реферальной ссылке).
--   • В комнате список договорённостей. У каждого пункта две галочки: клиента и специалиста.
--     Шкала готовности = доля пунктов, которые подтвердили обе стороны.
--   • Каждое действие (галочка, новый пункт, правка, удаление) пишется в журнал. Журнал нельзя
--     изменить или удалить: при споре его видит администратор.
--   • Раз в день бот напоминает в Telegram о празднике (за 30, 7 и 1 день) и о сроках пунктов.
--
-- Все изменения идут только через функции ниже, напрямую писать в таблицы нельзя.
-- Выполнить один раз: Supabase → SQL Editor → New query → вставить → Run.
-- Скрипт можно запускать повторно.

-- 1. Комнаты ----------------------------------------------------------------------------
create table if not exists public.event_rooms (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  client_id uuid references auth.users(id) on delete set null,
  request_id uuid references public.requests(id) on delete set null,
  title text not null check (char_length(trim(title)) between 1 and 120),
  event_date date,
  city text check (city is null or char_length(city) <= 120),
  venue text check (venue is null or char_length(venue) <= 200),
  guests integer check (guests is null or guests between 0 and 5000),
  client_name text check (client_name is null or char_length(client_name) <= 120),
  invite_token uuid not null default gen_random_uuid() unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists event_rooms_owner_idx on public.event_rooms (owner_id);
create index if not exists event_rooms_client_idx on public.event_rooms (client_id);
create unique index if not exists event_rooms_request_uidx on public.event_rooms (request_id) where request_id is not null;

-- 2. Участники (на этапе 1: специалист, который открыл комнату, и клиент) ------------------
create table if not exists public.event_room_members (
  room_id uuid not null references public.event_rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'client', 'specialist')),
  title text check (title is null or char_length(title) <= 80),
  created_at timestamptz not null default now(),
  primary key (room_id, user_id)
);
create index if not exists event_room_members_user_idx on public.event_room_members (user_id);

-- 3. Договорённости ----------------------------------------------------------------------
create table if not exists public.event_room_items (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.event_rooms(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 200),
  due_date date,
  assignee_id uuid references auth.users(id) on delete set null,  -- какой специалист отвечает
  client_ok_at timestamptz,
  spec_ok_at timestamptz,
  spec_ok_by uuid references auth.users(id) on delete set null,
  sort integer not null default 0,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists event_room_items_room_idx on public.event_room_items (room_id, sort, created_at);

-- 4. Журнал (только добавление) ---------------------------------------------------------
create table if not exists public.event_room_log (
  id bigint generated always as identity primary key,
  room_id uuid not null references public.event_rooms(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  details text,
  created_at timestamptz not null default now()
);
create index if not exists event_room_log_room_idx on public.event_room_log (room_id, created_at desc);

-- 5. Какие напоминания уже отправлены (пишет только сервер) -------------------------------
create table if not exists public.event_room_reminders (
  room_id uuid not null references public.event_rooms(id) on delete cascade,
  key text not null,
  sent_at timestamptz not null default now(),
  primary key (room_id, key)
);

-- 6. Роль текущего пользователя в комнате --------------------------------------------------
create or replace function public.event_room_role(p_room uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select m.role from public.event_room_members m where m.room_id = p_room and m.user_id = auth.uid();
$$;
revoke all on function public.event_room_role(uuid) from public, anon;
grant execute on function public.event_room_role(uuid) to authenticated;

-- 7. Доступ: читать могут участники и администратор, писать — только через функции -----------
alter table public.event_rooms enable row level security;
alter table public.event_room_members enable row level security;
alter table public.event_room_items enable row level security;
alter table public.event_room_log enable row level security;
alter table public.event_room_reminders enable row level security;

revoke all on public.event_rooms, public.event_room_members, public.event_room_items,
  public.event_room_log, public.event_room_reminders from anon, authenticated;
grant select on public.event_rooms, public.event_room_members, public.event_room_items,
  public.event_room_log to authenticated;

drop policy if exists "event_rooms: members" on public.event_rooms;
create policy "event_rooms: members" on public.event_rooms for select to authenticated
using (public.event_room_role(id) is not null or public.is_current_user_admin());

drop policy if exists "event_room_members: members" on public.event_room_members;
create policy "event_room_members: members" on public.event_room_members for select to authenticated
using (public.event_room_role(room_id) is not null or public.is_current_user_admin());

drop policy if exists "event_room_items: members" on public.event_room_items;
create policy "event_room_items: members" on public.event_room_items for select to authenticated
using (public.event_room_role(room_id) is not null or public.is_current_user_admin());

drop policy if exists "event_room_log: members" on public.event_room_log;
create policy "event_room_log: members" on public.event_room_log for select to authenticated
using (public.event_room_role(room_id) is not null or public.is_current_user_admin());

-- Запись в журнал (внутренняя)
create or replace function public.event_room_write_log(p_room uuid, p_action text, p_details text)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.event_room_log (room_id, actor_id, action, details)
  values (p_room, auth.uid(), p_action, left(p_details, 500));
$$;
revoke all on function public.event_room_write_log(uuid, text, text) from public, anon, authenticated;

-- 8. Открыть комнату ------------------------------------------------------------------------
-- p_items: [{"title": "...", "due_date": "2027-01-15"}, ...] — стартовые договорённости из шаблона.
-- Если комната по этой заявке уже есть, возвращает её.
create or replace function public.create_event_room(
  p_title text,
  p_event_date date default null,
  p_city text default null,
  p_venue text default null,
  p_guests integer default null,
  p_client_name text default null,
  p_request uuid default null,
  p_items jsonb default '[]'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room uuid;
  v_client uuid;
  r public.requests%rowtype;
  it jsonb;
  n integer := 0;
begin
  if auth.uid() is null then raise exception 'NOT_SIGNED_IN'; end if;
  if not exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'specialist') then
    raise exception 'ONLY_SPECIALIST';
  end if;
  if coalesce(trim(p_title), '') = '' then raise exception 'EMPTY_TITLE'; end if;

  if p_request is not null then
    select * into r from public.requests where id = p_request;
    if not found or r.specialist_id is distinct from auth.uid() then raise exception 'NOT_YOUR_REQUEST'; end if;
    select id into v_room from public.event_rooms where request_id = p_request;
    if v_room is not null then return v_room; end if;
    if r.client_id is distinct from auth.uid() then v_client := r.client_id; end if;
  end if;

  insert into public.event_rooms (owner_id, client_id, request_id, title, event_date, city, venue, guests, client_name)
  values (
    auth.uid(), v_client, p_request, left(trim(p_title), 120), p_event_date,
    nullif(left(trim(coalesce(p_city, '')), 120), ''), nullif(left(trim(coalesce(p_venue, '')), 200), ''),
    p_guests, nullif(left(trim(coalesce(p_client_name, '')), 120), '')
  )
  returning id into v_room;

  insert into public.event_room_members (room_id, user_id, role) values (v_room, auth.uid(), 'owner');
  if v_client is not null then
    insert into public.event_room_members (room_id, user_id, role) values (v_room, v_client, 'client')
    on conflict do nothing;
  end if;

  for it in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    exit when n >= 60;
    if coalesce(trim(it->>'title'), '') <> '' then
      insert into public.event_room_items (room_id, title, due_date, assignee_id, sort, created_by)
      values (v_room, left(trim(it->>'title'), 200), nullif(it->>'due_date', '')::date, auth.uid(), n, auth.uid());
      n := n + 1;
    end if;
  end loop;

  perform public.event_room_write_log(v_room, 'room_created', p_title);
  return v_room;
end;
$$;
revoke all on function public.create_event_room(text, date, text, text, integer, text, uuid, jsonb) from public, anon;
grant execute on function public.create_event_room(text, date, text, text, integer, text, uuid, jsonb) to authenticated;

-- 9. Изменить данные праздника (только тот, кто открыл комнату) -------------------------------
create or replace function public.update_event_room(
  p_room uuid, p_title text, p_event_date date, p_city text, p_venue text, p_guests integer
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  old public.event_rooms%rowtype;
begin
  select * into old from public.event_rooms where id = p_room;
  if not found or old.owner_id is distinct from auth.uid() then raise exception 'NOT_OWNER'; end if;
  if coalesce(trim(p_title), '') = '' then raise exception 'EMPTY_TITLE'; end if;
  update public.event_rooms
     set title = left(trim(p_title), 120),
         event_date = p_event_date,
         city = nullif(left(trim(coalesce(p_city, '')), 120), ''),
         venue = nullif(left(trim(coalesce(p_venue, '')), 200), ''),
         guests = p_guests,
         updated_at = now()
   where id = p_room;
  if old.event_date is distinct from p_event_date then
    perform public.event_room_write_log(p_room, 'date_changed',
      coalesce(to_char(old.event_date, 'DD.MM.YYYY'), '—') || ' → ' || coalesce(to_char(p_event_date, 'DD.MM.YYYY'), '—'));
    -- Новая дата: напоминания о празднике отправим заново
    delete from public.event_room_reminders where room_id = p_room and key like 'event:%';
  end if;
end;
$$;
revoke all on function public.update_event_room(uuid, text, date, text, text, integer) from public, anon;
grant execute on function public.update_event_room(uuid, text, date, text, text, integer) to authenticated;

-- 10. Приглашение: что видит человек по ссылке до входа ----------------------------------------
create or replace function public.event_room_invite(p_token uuid)
returns table (title text, event_date date, city text, owner_id uuid, owner_name text, has_client boolean)
language sql
stable
security definer
set search_path = public
as $$
  select r.title, r.event_date, r.city, r.owner_id, p.full_name, r.client_id is not null
  from public.event_rooms r
  left join public.profiles p on p.id = r.owner_id
  where r.invite_token = p_token;
$$;
revoke all on function public.event_room_invite(uuid) from public;
grant execute on function public.event_room_invite(uuid) to anon, authenticated;

-- Войти в комнату по приглашению. Первый, кто вошёл (кроме специалиста-хозяина), становится клиентом.
create or replace function public.join_event_room(p_token uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.event_rooms%rowtype;
begin
  if auth.uid() is null then raise exception 'NOT_SIGNED_IN'; end if;
  select * into r from public.event_rooms where invite_token = p_token;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if exists (select 1 from public.event_room_members m where m.room_id = r.id and m.user_id = auth.uid()) then
    return r.id;
  end if;
  if r.client_id is not null then raise exception 'ROOM_TAKEN'; end if;

  update public.event_rooms set client_id = auth.uid(), updated_at = now() where id = r.id;
  insert into public.event_room_members (room_id, user_id, role) values (r.id, auth.uid(), 'client');
  perform public.event_room_write_log(r.id, 'client_joined', null);
  return r.id;
end;
$$;
revoke all on function public.join_event_room(uuid) from public, anon;
grant execute on function public.join_event_room(uuid) to authenticated;

-- Новая ссылка-приглашение (старая перестаёт работать). Только хозяин и пока клиента нет.
create or replace function public.reset_event_room_invite(p_room uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v uuid := gen_random_uuid();
begin
  update public.event_rooms set invite_token = v
   where id = p_room and owner_id = auth.uid() and client_id is null;
  if not found then raise exception 'NOT_ALLOWED'; end if;
  return v;
end;
$$;
revoke all on function public.reset_event_room_invite(uuid) from public, anon;
grant execute on function public.reset_event_room_invite(uuid) to authenticated;

-- 11. Участники с именами ----------------------------------------------------------------------
create or replace function public.event_room_people(p_room uuid)
returns table (user_id uuid, role text, title text, full_name text, avatar_url text)
language sql
stable
security definer
set search_path = public
as $$
  select m.user_id, m.role, m.title, p.full_name, p.avatar_url
  from public.event_room_members m
  left join public.profiles p on p.id = m.user_id
  where m.room_id = p_room
    and (public.event_room_role(p_room) is not null or public.is_current_user_admin())
  order by case m.role when 'owner' then 0 when 'client' then 1 else 2 end, m.created_at;
$$;
revoke all on function public.event_room_people(uuid) from public, anon;
grant execute on function public.event_room_people(uuid) to authenticated;

-- 12. Договорённости -----------------------------------------------------------------------------
create or replace function public.event_room_add_item(p_room uuid, p_title text, p_due date default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text := public.event_room_role(p_room);
  v_id uuid;
  v_assignee uuid;
begin
  if v_role is null then raise exception 'NOT_MEMBER'; end if;
  if coalesce(trim(p_title), '') = '' then raise exception 'EMPTY_TITLE'; end if;
  if (select count(*) from public.event_room_items where room_id = p_room) >= 200 then raise exception 'TOO_MANY'; end if;
  -- Пункт специалиста — на нём; пункт клиента — на специалисте, который открыл комнату
  v_assignee := case when v_role = 'client' then (select owner_id from public.event_rooms where id = p_room) else auth.uid() end;
  insert into public.event_room_items (room_id, title, due_date, assignee_id, sort, created_by)
  values (p_room, left(trim(p_title), 200), p_due, v_assignee,
          coalesce((select max(sort) + 1 from public.event_room_items where room_id = p_room), 0), auth.uid())
  returning id into v_id;
  perform public.event_room_write_log(p_room, 'item_added', trim(p_title));
  return v_id;
end;
$$;
revoke all on function public.event_room_add_item(uuid, text, date) from public, anon;
grant execute on function public.event_room_add_item(uuid, text, date) to authenticated;

-- Правка пункта. Если поменялся текст, обе галочки снимаются: подтверждать нужно новый текст.
create or replace function public.event_room_edit_item(p_item uuid, p_title text, p_due date)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  it public.event_room_items%rowtype;
  v_role text;
begin
  select * into it from public.event_room_items where id = p_item;
  if not found then raise exception 'NOT_FOUND'; end if;
  v_role := public.event_room_role(it.room_id);
  if v_role is null then raise exception 'NOT_MEMBER'; end if;
  if v_role <> 'owner' and it.created_by is distinct from auth.uid() then raise exception 'NOT_ALLOWED'; end if;
  if coalesce(trim(p_title), '') = '' then raise exception 'EMPTY_TITLE'; end if;

  if trim(p_title) <> it.title then
    update public.event_room_items
       set title = left(trim(p_title), 200), due_date = p_due,
           client_ok_at = null, spec_ok_at = null, spec_ok_by = null
     where id = p_item;
    perform public.event_room_write_log(it.room_id, 'item_renamed', it.title || ' → ' || trim(p_title));
  elsif it.due_date is distinct from p_due then
    update public.event_room_items set due_date = p_due where id = p_item;
    perform public.event_room_write_log(it.room_id, 'item_due_changed',
      it.title || ': ' || coalesce(to_char(it.due_date, 'DD.MM.YYYY'), '—') || ' → ' || coalesce(to_char(p_due, 'DD.MM.YYYY'), '—'));
  end if;
end;
$$;
revoke all on function public.event_room_edit_item(uuid, text, date) from public, anon;
grant execute on function public.event_room_edit_item(uuid, text, date) to authenticated;

create or replace function public.event_room_delete_item(p_item uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  it public.event_room_items%rowtype;
  v_role text;
begin
  select * into it from public.event_room_items where id = p_item;
  if not found then return; end if;
  v_role := public.event_room_role(it.room_id);
  if v_role is null then raise exception 'NOT_MEMBER'; end if;
  if v_role <> 'owner' and it.created_by is distinct from auth.uid() then raise exception 'NOT_ALLOWED'; end if;
  -- Пункт, который подтвердили обе стороны, удалить нельзя: это часть истории
  if it.client_ok_at is not null and it.spec_ok_at is not null then raise exception 'CONFIRMED'; end if;
  delete from public.event_room_items where id = p_item;
  perform public.event_room_write_log(it.room_id, 'item_deleted', it.title);
end;
$$;
revoke all on function public.event_room_delete_item(uuid) from public, anon;
grant execute on function public.event_room_delete_item(uuid) to authenticated;

-- Галочка: клиент ставит свою, специалист свою. Снять можно, но это тоже попадёт в журнал.
create or replace function public.event_room_tick(p_item uuid, p_done boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  it public.event_room_items%rowtype;
  v_role text;
begin
  select * into it from public.event_room_items where id = p_item;
  if not found then raise exception 'NOT_FOUND'; end if;
  v_role := public.event_room_role(it.room_id);
  if v_role is null then raise exception 'NOT_MEMBER'; end if;

  if v_role = 'client' then
    update public.event_room_items set client_ok_at = case when p_done then now() end where id = p_item;
    perform public.event_room_write_log(it.room_id, case when p_done then 'client_ok' else 'client_unok' end, it.title);
  else
    -- Специалист отмечает свои пункты; хозяин комнаты — любые
    if v_role <> 'owner' and it.assignee_id is distinct from auth.uid() then raise exception 'NOT_ALLOWED'; end if;
    update public.event_room_items
       set spec_ok_at = case when p_done then now() end,
           spec_ok_by = case when p_done then auth.uid() end
     where id = p_item;
    perform public.event_room_write_log(it.room_id, case when p_done then 'spec_ok' else 'spec_unok' end, it.title);
  end if;
end;
$$;
revoke all on function public.event_room_tick(uuid, boolean) from public, anon;
grant execute on function public.event_room_tick(uuid, boolean) to authenticated;
