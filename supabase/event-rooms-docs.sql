-- «Комната праздника», этап 2: документы, референсы, галерея и «проверенный заказ».
-- Сначала должен быть выполнен supabase/event-rooms.sql.
--
-- Как работает:
--   • Смета: специалист пишет строки с суммами, клиент и специалист ставят галочки «согласовано».
--     Если смету поменять, галочки снимаются. Согласованную обеими сторонами смету удалить нельзя.
--   • Ссылки: договор (PDF на Google Диске), референсы (Pinterest, Instagram), что угодно ещё.
--   • Картинки-референсы: до 6 штук на комнату, браузер сжимает их до ~150 КБ. Хранятся в закрытом
--     бакете event-rooms, видят только участники. Удаляются через 60 дней после праздника.
--   • Галерея после праздника: ссылка на Telegram-группу или альбом Google Фото. Сами фото у нас не хранятся.
--   • «Проверенный заказ»: отзыв, у которого клиент подтвердил, что праздник состоялся
--     (вопрос «Как прошло мероприятие?»), или заказ выполнен и клиент вёл его в комнате праздника.
--
-- Выполнить один раз: Supabase → SQL Editor → New query → вставить → Run.
-- Скрипт можно запускать повторно.

-- 1. Галерея ----------------------------------------------------------------------------
alter table public.event_rooms add column if not exists gallery_url text
  check (gallery_url is null or (char_length(gallery_url) <= 500 and gallery_url ~ '^https://'));

-- 2. Документы ---------------------------------------------------------------------------
create table if not exists public.event_room_docs (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.event_rooms(id) on delete cascade,
  kind text not null check (kind in ('estimate', 'link', 'image')),
  category text not null default 'other' check (category in ('estimate', 'contract', 'reference', 'other')),
  title text not null check (char_length(trim(title)) between 1 and 160),
  url text check (url is null or (char_length(url) <= 1000 and url ~ '^https://')),
  file_path text check (file_path is null or char_length(file_path) <= 300),
  lines jsonb,
  total numeric(12, 2),
  client_ok_at timestamptz,
  spec_ok_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists event_room_docs_room_idx on public.event_room_docs (room_id, created_at);

alter table public.event_room_docs enable row level security;
revoke all on public.event_room_docs from anon, authenticated;
grant select on public.event_room_docs to authenticated;

drop policy if exists "event_room_docs: members" on public.event_room_docs;
create policy "event_room_docs: members" on public.event_room_docs for select to authenticated
using (public.event_room_role(room_id) is not null or public.is_current_user_admin());

-- 3. Смета: создать или изменить (только специалисты комнаты) ------------------------------
-- p_lines: [{"title": "Съёмка 8 часов", "amount": 1500}, ...]
create or replace function public.event_room_save_estimate(p_room uuid, p_doc uuid, p_title text, p_lines jsonb)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text := public.event_room_role(p_room);
  v_lines jsonb := '[]'::jsonb;
  v_total numeric := 0;
  it jsonb;
  amt numeric;
  v_id uuid := p_doc;
  old public.event_room_docs%rowtype;
begin
  if v_role is null or v_role = 'client' then raise exception 'ONLY_SPECIALIST'; end if;
  if coalesce(trim(p_title), '') = '' then raise exception 'EMPTY_TITLE'; end if;
  for it in select * from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) loop
    exit when jsonb_array_length(v_lines) >= 50;
    continue when coalesce(trim(it->>'title'), '') = '';
    amt := case when (it->>'amount') ~ '^-?[0-9]+(\.[0-9]+)?$' then round((it->>'amount')::numeric, 2) else 0 end;
    if amt < 0 or amt > 1000000 then raise exception 'BAD_AMOUNT'; end if;
    v_lines := v_lines || jsonb_build_object('title', left(trim(it->>'title'), 200), 'amount', amt);
    v_total := v_total + amt;
  end loop;
  if jsonb_array_length(v_lines) = 0 then raise exception 'EMPTY_ESTIMATE'; end if;

  if v_id is null then
    if (select count(*) from public.event_room_docs where room_id = p_room) >= 60 then raise exception 'TOO_MANY'; end if;
    insert into public.event_room_docs (room_id, kind, category, title, lines, total, created_by)
    values (p_room, 'estimate', 'estimate', left(trim(p_title), 160), v_lines, v_total, auth.uid())
    returning id into v_id;
    perform public.event_room_write_log(p_room, 'estimate_added', trim(p_title) || ': ' || v_total || ' €');
  else
    select * into old from public.event_room_docs where id = v_id and room_id = p_room and kind = 'estimate';
    if not found then raise exception 'NOT_FOUND'; end if;
    if v_role <> 'owner' and old.created_by is distinct from auth.uid() then raise exception 'NOT_ALLOWED'; end if;
    update public.event_room_docs
       set title = left(trim(p_title), 160), lines = v_lines, total = v_total,
           client_ok_at = null, spec_ok_at = null, updated_at = now()
     where id = v_id;
    perform public.event_room_write_log(p_room, 'estimate_changed',
      trim(p_title) || ': ' || coalesce(old.total::text, '0') || ' € → ' || v_total || ' €');
  end if;
  return v_id;
end;
$$;
revoke all on function public.event_room_save_estimate(uuid, uuid, text, jsonb) from public, anon;
grant execute on function public.event_room_save_estimate(uuid, uuid, text, jsonb) to authenticated;

-- Галочка «смета согласована»
create or replace function public.event_room_tick_doc(p_doc uuid, p_done boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  d public.event_room_docs%rowtype;
  v_role text;
begin
  select * into d from public.event_room_docs where id = p_doc and kind = 'estimate';
  if not found then raise exception 'NOT_FOUND'; end if;
  v_role := public.event_room_role(d.room_id);
  if v_role is null then raise exception 'NOT_MEMBER'; end if;
  if v_role = 'client' then
    update public.event_room_docs set client_ok_at = case when p_done then now() end where id = p_doc;
  else
    update public.event_room_docs set spec_ok_at = case when p_done then now() end where id = p_doc;
  end if;
  perform public.event_room_write_log(d.room_id,
    case when v_role = 'client' then (case when p_done then 'estimate_client_ok' else 'estimate_client_unok' end)
         else (case when p_done then 'estimate_spec_ok' else 'estimate_spec_unok' end) end,
    d.title || ': ' || coalesce(d.total::text, '0') || ' €');
end;
$$;
revoke all on function public.event_room_tick_doc(uuid, boolean) from public, anon;
grant execute on function public.event_room_tick_doc(uuid, boolean) to authenticated;

-- 4. Ссылки и картинки (любой участник) -------------------------------------------------------
create or replace function public.event_room_add_link(p_room uuid, p_category text, p_title text, p_url text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if public.event_room_role(p_room) is null then raise exception 'NOT_MEMBER'; end if;
  if p_category not in ('contract', 'reference', 'other') then raise exception 'BAD_CATEGORY'; end if;
  if coalesce(trim(p_url), '') !~ '^https://[^\s]+$' then raise exception 'BAD_URL'; end if;
  if (select count(*) from public.event_room_docs where room_id = p_room) >= 60 then raise exception 'TOO_MANY'; end if;
  insert into public.event_room_docs (room_id, kind, category, title, url, created_by)
  values (p_room, 'link', p_category, left(coalesce(nullif(trim(p_title), ''), 'Ссылка'), 160), left(trim(p_url), 1000), auth.uid())
  returning id into v_id;
  perform public.event_room_write_log(p_room, 'doc_added', coalesce(nullif(trim(p_title), ''), trim(p_url)));
  return v_id;
end;
$$;
revoke all on function public.event_room_add_link(uuid, text, text, text) from public, anon;
grant execute on function public.event_room_add_link(uuid, text, text, text) to authenticated;

-- Картинку сначала загружают в бакет event-rooms (папка = id комнаты), потом записывают здесь
create or replace function public.event_room_add_image(p_room uuid, p_path text, p_title text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if public.event_room_role(p_room) is null then raise exception 'NOT_MEMBER'; end if;
  if p_path is null or p_path !~ ('^' || p_room::text || '/[A-Za-z0-9_.-]+$') then raise exception 'BAD_PATH'; end if;
  if (select count(*) from public.event_room_docs where room_id = p_room and kind = 'image') >= 6 then
    raise exception 'TOO_MANY_IMAGES';
  end if;
  insert into public.event_room_docs (room_id, kind, category, title, file_path, created_by)
  values (p_room, 'image', 'reference', left(coalesce(nullif(trim(p_title), ''), 'Референс'), 160), p_path, auth.uid())
  returning id into v_id;
  perform public.event_room_write_log(p_room, 'image_added', coalesce(nullif(trim(p_title), ''), 'картинка'));
  return v_id;
end;
$$;
revoke all on function public.event_room_add_image(uuid, text, text) from public, anon;
grant execute on function public.event_room_add_image(uuid, text, text) to authenticated;

-- Удалить документ: тот, кто добавил, или хозяин комнаты. Согласованную смету удалить нельзя.
-- Возвращает путь картинки, чтобы браузер удалил и файл.
create or replace function public.event_room_delete_doc(p_doc uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  d public.event_room_docs%rowtype;
  v_role text;
begin
  select * into d from public.event_room_docs where id = p_doc;
  if not found then return null; end if;
  v_role := public.event_room_role(d.room_id);
  if v_role is null then raise exception 'NOT_MEMBER'; end if;
  if v_role <> 'owner' and d.created_by is distinct from auth.uid() then raise exception 'NOT_ALLOWED'; end if;
  if d.kind = 'estimate' and d.client_ok_at is not null and d.spec_ok_at is not null then raise exception 'CONFIRMED'; end if;
  delete from public.event_room_docs where id = p_doc;
  perform public.event_room_write_log(d.room_id, 'doc_deleted', d.title);
  return d.file_path;
end;
$$;
revoke all on function public.event_room_delete_doc(uuid) from public, anon;
grant execute on function public.event_room_delete_doc(uuid) to authenticated;

-- 5. Ссылка на галерею (любой участник) --------------------------------------------------------
create or replace function public.event_room_set_gallery(p_room uuid, p_url text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.event_room_role(p_room) is null then raise exception 'NOT_MEMBER'; end if;
  if p_url is not null and trim(p_url) <> '' and trim(p_url) !~ '^https://[^\s]+$' then raise exception 'BAD_URL'; end if;
  update public.event_rooms set gallery_url = nullif(left(trim(coalesce(p_url, '')), 500), ''), updated_at = now() where id = p_room;
  perform public.event_room_write_log(p_room, 'gallery_set', nullif(trim(coalesce(p_url, '')), ''));
end;
$$;
revoke all on function public.event_room_set_gallery(uuid, text) from public, anon;
grant execute on function public.event_room_set_gallery(uuid, text) to authenticated;

-- 6. Закрытый бакет для картинок-референсов ---------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-rooms', 'event-rooms', false, 409600, array['image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = false, file_size_limit = 409600, allowed_mime_types = array['image/jpeg', 'image/webp'];

-- Папка файла = id комнаты; доступ только участникам этой комнаты
create or replace function public.event_room_storage_ok(p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  folder text := split_part(p_name, '/', 1);
begin
  if folder !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return false; end if;
  return public.event_room_role(folder::uuid) is not null or public.is_current_user_admin();
end;
$$;
revoke all on function public.event_room_storage_ok(text) from public, anon;
grant execute on function public.event_room_storage_ok(text) to authenticated;

drop policy if exists "event-rooms: members read" on storage.objects;
create policy "event-rooms: members read" on storage.objects for select to authenticated
using (bucket_id = 'event-rooms' and public.event_room_storage_ok(name));

drop policy if exists "event-rooms: members upload" on storage.objects;
create policy "event-rooms: members upload" on storage.objects for insert to authenticated
with check (bucket_id = 'event-rooms' and public.event_room_storage_ok(name));

drop policy if exists "event-rooms: members delete" on storage.objects;
create policy "event-rooms: members delete" on storage.objects for delete to authenticated
using (bucket_id = 'event-rooms' and public.event_room_storage_ok(name));

-- 7. «Проверенный заказ» -------------------------------------------------------------------------
-- id заявок специалиста, отзывы по которым считаются проверенными. Видно всем (метка в анкете).
create or replace function public.verified_review_requests(p_specialist uuid)
returns table (request_id uuid)
language sql
stable
security definer
set search_path = public
as $$
  select rv.request_id
  from public.reviews rv
  join public.requests r on r.id = rv.request_id
  where rv.specialist_id = p_specialist
    and r.specialist_id = p_specialist
    and r.client_id = rv.client_id
    and (
      exists (select 1 from public.deal_confirmations d where d.request_id = r.id and d.happened)
      or (
        r.status = 'completed'
        and exists (select 1 from public.event_rooms er where er.request_id = r.id and er.client_id = r.client_id)
      )
    );
$$;
revoke all on function public.verified_review_requests(uuid) from public;
grant execute on function public.verified_review_requests(uuid) to anon, authenticated;
