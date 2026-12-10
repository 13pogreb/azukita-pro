-- «Комната праздника»: удаление комнаты тем, кто её открыл.
-- Сначала должен быть выполнен supabase/event-rooms.sql (и, если есть, event-rooms-docs.sql и event-rooms-team.sql).
--
-- Как работает:
--   • Удалить комнату может только специалист, который её открыл. Удаляется всё: договорённости,
--     документы, чат, участники.
--   • Если в комнату уже вошёл клиент, перед удалением журнал изменений копируется в архив.
--     Архив видит только администратор: если потом возникнет спор, история не потеряется.
--   • Функция возвращает пути картинок-референсов, чтобы сайт удалил и файлы.
--
-- Выполнить один раз: Supabase → SQL Editor → New query → вставить → Run.
-- Скрипт можно запускать повторно.

create table if not exists public.event_rooms_archive (
  room_id uuid primary key,
  title text not null,
  event_date date,
  owner_id uuid,
  client_id uuid,
  request_id uuid,
  log jsonb not null default '[]'::jsonb,
  deleted_by uuid,
  deleted_at timestamptz not null default now()
);
alter table public.event_rooms_archive enable row level security;
revoke all on public.event_rooms_archive from anon, authenticated;
grant select on public.event_rooms_archive to authenticated;

drop policy if exists "event_rooms_archive: admin" on public.event_rooms_archive;
create policy "event_rooms_archive: admin" on public.event_rooms_archive for select to authenticated
using (public.is_current_user_admin());

create or replace function public.delete_event_room(p_room uuid)
returns text[]
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.event_rooms%rowtype;
  v_paths text[] := '{}';
begin
  select * into r from public.event_rooms where id = p_room;
  if not found then return v_paths; end if;
  if r.owner_id is distinct from auth.uid() then raise exception 'NOT_OWNER'; end if;

  if r.client_id is not null then
    insert into public.event_rooms_archive (room_id, title, event_date, owner_id, client_id, request_id, log, deleted_by)
    values (
      r.id, r.title, r.event_date, r.owner_id, r.client_id, r.request_id,
      coalesce((select jsonb_agg(jsonb_build_object('at', l.created_at, 'actor', l.actor_id, 'action', l.action, 'details', l.details)
                                 order by l.id)
                  from public.event_room_log l where l.room_id = r.id), '[]'::jsonb),
      auth.uid()
    )
    on conflict (room_id) do nothing;
  end if;

  -- Картинки (если этап с документами подключён)
  if to_regclass('public.event_room_docs') is not null then
    execute 'select coalesce(array_agg(file_path), ''{}'') from public.event_room_docs where room_id = $1 and file_path is not null'
      into v_paths using r.id;
  end if;

  delete from public.event_rooms where id = r.id;
  return v_paths;
end;
$$;
revoke all on function public.delete_event_room(uuid) from public, anon;
grant execute on function public.delete_event_room(uuid) to authenticated;
