-- «Комната праздника», этап 3: команда праздника и общий чат.
-- Сначала должны быть выполнены supabase/event-rooms.sql и supabase/event-rooms-docs.sql.
--
-- Как работает:
--   • Специалист, который открыл комнату, добавляет коллег с сайта: они сразу видят комнату,
--     свои пункты договорённостей и общий чат. Коллега может выйти из комнаты сам.
--   • Тех, кого нет на сайте, зовут по отдельной ссылке /rooms/team/<код>: человек регистрируется
--     как специалист и попадает в команду. Ссылка клиента и ссылка команды разные.
--   • Хозяин комнаты может назначить пункт договорённостей любому специалисту команды.
--   • Общий чат: одна переписка на клиента и всю команду, только текст и ссылки.
--     Новые сообщения приходят сразу (Realtime), а в Telegram — короткое уведомление без текста.
--   • Заказы у коллег идут обычными заявками со стандартной комиссией.
--
-- Выполнить один раз: Supabase → SQL Editor → New query → вставить → Run.
-- Скрипт можно запускать повторно.

-- 1. Ссылка-приглашение для команды ----------------------------------------------------------
alter table public.event_rooms add column if not exists team_token uuid not null default gen_random_uuid();
create unique index if not exists event_rooms_team_token_uidx on public.event_rooms (team_token);

-- 2. Добавить специалиста с сайта (только хозяин комнаты) ----------------------------------------
create or replace function public.event_room_add_specialist(p_room uuid, p_user uuid, p_title text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.event_room_role(p_room) is distinct from 'owner' then raise exception 'NOT_OWNER'; end if;
  if not exists (select 1 from public.profiles p where p.id = p_user and p.role = 'specialist') then
    raise exception 'NOT_SPECIALIST';
  end if;
  if (select count(*) from public.event_room_members where room_id = p_room) >= 30 then raise exception 'TOO_MANY'; end if;
  insert into public.event_room_members (room_id, user_id, role, title)
  values (p_room, p_user, 'specialist', nullif(left(trim(coalesce(p_title, '')), 80), ''))
  on conflict (room_id, user_id) do nothing;
  if found then
    perform public.event_room_write_log(p_room, 'member_added',
      coalesce((select full_name from public.profiles where id = p_user), 'специалист'));
  end if;
end;
$$;
revoke all on function public.event_room_add_specialist(uuid, uuid, text) from public, anon;
grant execute on function public.event_room_add_specialist(uuid, uuid, text) to authenticated;

-- Подпись роли в команде («Фотограф», «Ведущий») — хозяин комнаты или сам специалист
create or replace function public.event_room_set_member_title(p_room uuid, p_user uuid, p_title text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.event_room_role(p_room) is distinct from 'owner' and p_user is distinct from auth.uid() then
    raise exception 'NOT_ALLOWED';
  end if;
  update public.event_room_members
     set title = nullif(left(trim(coalesce(p_title, '')), 80), '')
   where room_id = p_room and user_id = p_user and role = 'specialist';
end;
$$;
revoke all on function public.event_room_set_member_title(uuid, uuid, text) from public, anon;
grant execute on function public.event_room_set_member_title(uuid, uuid, text) to authenticated;

-- Убрать специалиста: хозяин убирает любого из команды, специалист выходит сам.
-- Его пункты переходят хозяину комнаты, галочки и журнал остаются.
create or replace function public.event_room_remove_specialist(p_room uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid := (select owner_id from public.event_rooms where id = p_room);
begin
  if public.event_room_role(p_room) is distinct from 'owner' and p_user is distinct from auth.uid() then
    raise exception 'NOT_ALLOWED';
  end if;
  delete from public.event_room_members where room_id = p_room and user_id = p_user and role = 'specialist';
  if not found then return; end if;
  update public.event_room_items set assignee_id = v_owner where room_id = p_room and assignee_id = p_user;
  perform public.event_room_write_log(p_room, case when p_user = auth.uid() then 'member_left' else 'member_removed' end,
    coalesce((select full_name from public.profiles where id = p_user), 'специалист'));
end;
$$;
revoke all on function public.event_room_remove_specialist(uuid, uuid) from public, anon;
grant execute on function public.event_room_remove_specialist(uuid, uuid) to authenticated;

-- 3. Приглашение в команду по ссылке --------------------------------------------------------------
create or replace function public.event_room_team_invite(p_token uuid)
returns table (title text, event_date date, city text, owner_id uuid, owner_name text)
language sql
stable
security definer
set search_path = public
as $$
  select r.title, r.event_date, r.city, r.owner_id, p.full_name
  from public.event_rooms r
  left join public.profiles p on p.id = r.owner_id
  where r.team_token = p_token;
$$;
revoke all on function public.event_room_team_invite(uuid) from public;
grant execute on function public.event_room_team_invite(uuid) to anon, authenticated;

create or replace function public.join_event_room_team(p_token uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.event_rooms%rowtype;
begin
  if auth.uid() is null then raise exception 'NOT_SIGNED_IN'; end if;
  select * into r from public.event_rooms where team_token = p_token;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if exists (select 1 from public.event_room_members m where m.room_id = r.id and m.user_id = auth.uid()) then
    return r.id;
  end if;
  if not exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'specialist') then
    raise exception 'ONLY_SPECIALIST';
  end if;
  if (select count(*) from public.event_room_members where room_id = r.id) >= 30 then raise exception 'TOO_MANY'; end if;
  insert into public.event_room_members (room_id, user_id, role) values (r.id, auth.uid(), 'specialist');
  perform public.event_room_write_log(r.id, 'member_joined', null);
  return r.id;
end;
$$;
revoke all on function public.join_event_room_team(uuid) from public, anon;
grant execute on function public.join_event_room_team(uuid) to authenticated;

create or replace function public.reset_event_room_team_invite(p_room uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v uuid := gen_random_uuid();
begin
  update public.event_rooms set team_token = v where id = p_room and owner_id = auth.uid();
  if not found then raise exception 'NOT_ALLOWED'; end if;
  return v;
end;
$$;
revoke all on function public.reset_event_room_team_invite(uuid) from public, anon;
grant execute on function public.reset_event_room_team_invite(uuid) to authenticated;

-- 4. Назначить пункт специалисту команды (хозяин комнаты) -----------------------------------------
create or replace function public.event_room_assign_item(p_item uuid, p_assignee uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  it public.event_room_items%rowtype;
begin
  select * into it from public.event_room_items where id = p_item;
  if not found then raise exception 'NOT_FOUND'; end if;
  if public.event_room_role(it.room_id) is distinct from 'owner' then raise exception 'NOT_OWNER'; end if;
  if not exists (select 1 from public.event_room_members m
                  where m.room_id = it.room_id and m.user_id = p_assignee and m.role in ('owner', 'specialist')) then
    raise exception 'NOT_MEMBER';
  end if;
  if it.assignee_id is not distinct from p_assignee then return; end if;
  -- Новый ответственный подтверждает сам
  update public.event_room_items set assignee_id = p_assignee, spec_ok_at = null, spec_ok_by = null where id = p_item;
  perform public.event_room_write_log(it.room_id, 'item_assigned',
    it.title || ' → ' || coalesce((select full_name from public.profiles where id = p_assignee), 'специалист'));
end;
$$;
revoke all on function public.event_room_assign_item(uuid, uuid) from public, anon;
grant execute on function public.event_room_assign_item(uuid, uuid) to authenticated;

-- 5. Общий чат --------------------------------------------------------------------------------------
create table if not exists public.event_room_messages (
  id bigint generated always as identity primary key,
  room_id uuid not null references public.event_rooms(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  body text not null check (char_length(trim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists event_room_messages_room_idx on public.event_room_messages (room_id, id desc);

alter table public.event_room_messages enable row level security;
revoke all on public.event_room_messages from anon, authenticated;
grant select, insert on public.event_room_messages to authenticated;

drop policy if exists "event_room_messages: members read" on public.event_room_messages;
create policy "event_room_messages: members read" on public.event_room_messages for select to authenticated
using (public.event_room_role(room_id) is not null or public.is_current_user_admin());

drop policy if exists "event_room_messages: members write" on public.event_room_messages;
create policy "event_room_messages: members write" on public.event_room_messages for insert to authenticated
with check (sender_id = auth.uid() and public.event_room_role(room_id) is not null);

-- Живые обновления (Realtime учитывает права выше)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables
                      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'event_room_messages') then
    execute 'alter publication supabase_realtime add table public.event_room_messages';
  end if;
end;
$$;
