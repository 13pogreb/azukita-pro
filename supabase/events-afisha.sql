-- «Давай сходим?» — афиша мероприятий Испании.
-- Выполнить один раз: Supabase → SQL Editor → New query → вставить → Run.
-- Скрипт можно запускать повторно: он ничего не удаляет и не трогает другие разделы сайта.
--
-- Что создаётся:
--   events                 — сами мероприятия (импорт, от организаторов, от администратора)
--   event_sources          — источники автоматического поиска (Ticketmaster, открытые данные городов, iCal, RSS, страницы с Schema.org)
--   event_allowed_domains  — безопасный список доменов, с которых сайту разрешено что-то скачивать
--   event_settings         — настройки афиши (одна строка)
--   event_import_runs      — журнал запусков импорта (для статистики)
--   event_publish_queue    — очередь публикаций в Telegram-канал
--   бакет events           — афиши, которые загружают организаторы
--
-- Права:
--   * все видят только одобренные мероприятия и только публичные колонки;
--   * вошедший пользователь может предложить мероприятие (оно уходит на модерацию)
--     и видеть/удалять свои непроверенные заявки;
--   * всё остальное (модерация, импорт, Telegram) делает только сервер сайта с секретным ключом
--     после проверки, что запрос пришёл от администратора.

create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------------------
-- 1. Источники и разрешённые домены
-- ---------------------------------------------------------------------------
create table if not exists public.event_allowed_domains (
  domain text primary key check (domain ~ '^[a-z0-9.-]+\.[a-z]{2,}$'),
  note text,
  created_at timestamptz not null default now()
);

create table if not exists public.event_sources (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  kind text not null check (kind in ('ticketmaster', 'madrid_open_data', 'ics', 'rss', 'jsonld')),
  url text check (url is null or (char_length(url) <= 500 and url ~ '^https://')),
  enabled boolean not null default false,
  -- Город/провинция по умолчанию, если источник их не указывает (например, афиша одного города)
  default_city text,
  default_province text,
  default_category text,
  max_events int not null default 100 check (max_events between 1 and 300),
  notes text,
  last_run_at timestamptz,
  last_status text,
  last_error text,
  last_found int,
  last_new int,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 2. Мероприятия
-- ---------------------------------------------------------------------------
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  slug text unique,
  title text not null check (char_length(title) between 2 and 200),
  original_title text check (original_title is null or char_length(original_title) <= 300),
  summary_ru text check (summary_ru is null or char_length(summary_ru) <= 1500),
  -- Короткий фрагмент описания из источника (видит только администратор, помогает написать summary_ru)
  source_excerpt text check (source_excerpt is null or char_length(source_excerpt) <= 600),
  language text check (language is null or char_length(language) <= 40),
  category text not null default 'other' check (category in (
    'concerts', 'festivals', 'parties', 'theatre', 'standup', 'kids', 'exhibitions', 'fairs',
    'sport', 'quiz', 'workshops', 'food', 'networking', 'free_city', 'other')),
  country text not null default 'España',
  province text check (province is null or char_length(province) <= 80),
  city text check (city is null or char_length(city) <= 80),
  venue_name text check (venue_name is null or char_length(venue_name) <= 200),
  address text check (address is null or char_length(address) <= 300),
  lat double precision,
  lng double precision,
  starts_at timestamptz not null,
  ends_at timestamptz,
  -- Время начала неизвестно (в источнике только дата)
  time_unknown boolean not null default false,
  timezone text not null default 'Europe/Madrid',
  -- До какого момента событие считается актуальным (для фильтров и архива)
  visible_until timestamptz generated always as (coalesce(ends_at, starts_at)) stored,
  is_free boolean,
  price_min numeric(10, 2) check (price_min is null or price_min >= 0),
  price_max numeric(10, 2) check (price_max is null or price_max >= 0),
  currency text not null default 'EUR',
  price_text text check (price_text is null or char_length(price_text) <= 120),
  image_url text check (image_url is null or (char_length(image_url) <= 800 and image_url ~ '^https://')),
  image_credit text check (image_credit is null or char_length(image_credit) <= 200),
  source_url text check (source_url is null or (char_length(source_url) <= 800 and source_url ~ '^https?://')),
  ticket_url text check (ticket_url is null or (char_length(ticket_url) <= 800 and ticket_url ~ '^https?://')),
  organizer_name text check (organizer_name is null or char_length(organizer_name) <= 200),
  -- Откуда событие: import — найдено автоматически, organizer — добавил организатор, admin — администратор
  origin text not null default 'organizer' check (origin in ('import', 'organizer', 'admin')),
  source_id uuid references public.event_sources(id) on delete set null,
  source_name text,
  external_id text check (external_id is null or char_length(external_id) <= 200),
  dedupe_key text,
  submitted_by uuid references auth.users(id) on delete set null,
  -- draft — найдено импортом, pending — прислал организатор, approved — опубликовано,
  -- rejected — отклонено, hidden — скрыто администратором
  moderation_status text not null default 'pending' check (moderation_status in ('draft', 'pending', 'approved', 'rejected', 'hidden')),
  moderation_note text check (moderation_note is null or char_length(moderation_note) <= 500),
  event_status text not null default 'scheduled' check (event_status in ('scheduled', 'cancelled', 'postponed', 'rescheduled')),
  -- Администратор правил карточку: импорт больше не перезаписывает тексты и категорию
  admin_edited boolean not null default false,
  archived boolean not null default false,
  last_checked_at timestamptz,
  approved_at timestamptz,
  approved_by uuid,
  -- Telegram
  tg_status text not null default 'none' check (tg_status in ('none', 'queued', 'sent', 'failed', 'skipped')),
  tg_chat text,
  tg_message_id bigint,
  tg_has_photo boolean,
  tg_posted_at timestamptz,
  tg_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or ends_at >= starts_at),
  check (price_max is null or price_min is null or price_max >= price_min)
);

-- Дубли: один и тот же внешний ID из одного источника — одно событие
create unique index if not exists events_source_external_uidx
  on public.events (source_id, external_id) where source_id is not null and external_id is not null;
create index if not exists events_dedupe_idx on public.events (dedupe_key) where dedupe_key is not null;
-- Публичная афиша: только одобренные и не в архиве, по дате
create index if not exists events_public_idx
  on public.events (visible_until, starts_at) where moderation_status = 'approved' and archived = false;
create index if not exists events_public_city_idx
  on public.events (city, starts_at) where moderation_status = 'approved' and archived = false;
create index if not exists events_public_province_idx
  on public.events (province, starts_at) where moderation_status = 'approved' and archived = false;
create index if not exists events_public_category_idx
  on public.events (category, starts_at) where moderation_status = 'approved' and archived = false;
create index if not exists events_title_trgm_idx on public.events using gin (title extensions.gin_trgm_ops);
-- Админка: очередь модерации
create index if not exists events_moderation_idx on public.events (moderation_status, starts_at);
create index if not exists events_submitted_by_idx on public.events (submitted_by) where submitted_by is not null;
create index if not exists events_tg_posted_idx on public.events (tg_posted_at) where tg_posted_at is not null;

-- ---------------------------------------------------------------------------
-- 3. Настройки, журнал импорта, очередь Telegram
-- ---------------------------------------------------------------------------
create table if not exists public.event_settings (
  id boolean primary key default true check (id),
  import_enabled boolean not null default true,
  -- Автопубликация в Telegram после одобрения. По умолчанию ВЫКЛЮЧЕНА.
  tg_autopublish boolean not null default false,
  tg_daily_limit int not null default 5 check (tg_daily_limit between 0 and 50),
  max_import_per_run int not null default 300 check (max_import_per_run between 1 and 1000),
  days_ahead int not null default 60 check (days_ahead between 1 and 365),
  cities text[] not null default array['Torrevieja', 'Alicante', 'Benidorm', 'Valencia', 'Murcia', 'Málaga', 'Marbella', 'Madrid', 'Barcelona'],
  categories text[] not null default array['concerts', 'festivals', 'parties', 'theatre', 'standup', 'kids', 'exhibitions', 'fairs', 'sport', 'quiz', 'workshops', 'food', 'networking', 'free_city', 'other'],
  -- На будущее: платный ИИ (перевод, классификация). Выключен, бюджет 0.
  ai_enabled boolean not null default false,
  ai_monthly_budget_eur numeric(8, 2) not null default 0 check (ai_monthly_budget_eur >= 0),
  ai_daily_request_limit int not null default 0 check (ai_daily_request_limit >= 0),
  updated_at timestamptz not null default now()
);
insert into public.event_settings (id) values (true) on conflict (id) do nothing;

create table if not exists public.event_import_runs (
  id uuid primary key default gen_random_uuid(),
  trigger text not null check (trigger in ('cron', 'manual')),
  source_id uuid references public.event_sources(id) on delete set null,
  source_name text,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  found int not null default 0,
  created int not null default 0,
  updated int not null default 0,
  duplicates int not null default 0,
  skipped int not null default 0,
  status text not null default 'running' check (status in ('running', 'ok', 'error', 'skipped')),
  error text
);
create index if not exists event_import_runs_started_idx on public.event_import_runs (started_at desc);

create table if not exists public.event_publish_queue (
  id bigserial primary key,
  event_id uuid not null references public.events(id) on delete cascade,
  action text not null check (action in ('post', 'edit', 'delete')),
  -- pending — ждёт, processing — отправляется, done — готово, failed — ошибка (можно повторить из админки)
  status text not null default 'pending' check (status in ('pending', 'processing', 'done', 'failed', 'cancelled')),
  attempts int not null default 0,
  next_attempt_at timestamptz not null default now(),
  locked_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  done_at timestamptz
);
-- Одно событие не может стоять в очереди дважды с одним действием — защита от двойной публикации
create unique index if not exists event_publish_queue_active_uidx
  on public.event_publish_queue (event_id, action) where status in ('pending', 'processing');
create index if not exists event_publish_queue_pending_idx
  on public.event_publish_queue (next_attempt_at) where status = 'pending';

-- ---------------------------------------------------------------------------
-- 4. Служебные функции и триггеры
-- ---------------------------------------------------------------------------
-- Транслитерация для адреса страницы (/events/kontsert-v-alikante-3f9a1c)
create or replace function public.event_slugify(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select trim(both '-' from left(regexp_replace(
    translate(
      replace(replace(replace(replace(replace(replace(replace(replace(lower(coalesce(p, '')),
        'ж', 'zh'), 'ч', 'ch'), 'ш', 'sh'), 'щ', 'sch'), 'ю', 'yu'), 'я', 'ya'), 'х', 'h'), 'ц', 'ts'),
      'абвгдеёзийклмнопрстуфыэáàäâéèëêíìïîóòöôúùüûñç',
      'abvgdeeziiklmnoprstufyeaaaaeeeeiiiioooouuuunc'),
    '[^a-z0-9]+', '-', 'g'), 60))
$$;

-- Кто сейчас пишет в таблицу: сервер сайта (секретный ключ), SQL Editor или администратор
create or replace function public.event_is_privileged()
returns boolean
language sql
stable
set search_path = ''
as $$
  select current_user in ('service_role', 'postgres', 'supabase_admin') or coalesce(public.is_current_user_admin(), false)
$$;

-- Сколько мероприятий пользователь предложил за сутки (для ограничения спама)
create or replace function public.event_my_recent_submissions()
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::int from public.events
  where submitted_by = auth.uid() and created_at > now() - interval '24 hours'
$$;
revoke all on function public.event_my_recent_submissions() from public, anon;
grant execute on function public.event_my_recent_submissions() to authenticated;

create or replace function public.events_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_recent int;
begin
  if tg_op = 'INSERT' then
    if not public.event_is_privileged() then
      -- Обычный пользователь может только предложить мероприятие на модерацию
      if auth.uid() is null then
        raise exception 'Нужно войти на сайт';
      end if;
      v_recent := public.event_my_recent_submissions();
      if v_recent >= 5 then
        raise exception 'Можно предложить не больше 5 мероприятий в сутки';
      end if;
      new.submitted_by := auth.uid();
      new.origin := 'organizer';
      new.moderation_status := 'pending';
      new.moderation_note := null;
      new.event_status := 'scheduled';
      new.source_id := null;
      new.source_name := null;
      new.external_id := null;
      new.source_excerpt := null;
      new.admin_edited := false;
      new.archived := false;
      new.approved_at := null;
      new.approved_by := null;
      new.tg_status := 'none';
      new.tg_chat := null;
      new.tg_message_id := null;
      new.tg_has_photo := null;
      new.tg_posted_at := null;
      new.tg_error := null;
      new.last_checked_at := null;
      new.country := 'España';
      new.timezone := 'Europe/Madrid';
      new.currency := 'EUR';
      -- Своя афиша — только из бакета events
      if new.image_url is not null and new.image_url !~ '^https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/events/' then
        new.image_url := null;
      end if;
    end if;
    new.created_at := now();
    if new.slug is null or new.slug = '' then
      new.slug := coalesce(nullif(public.event_slugify(new.title), ''), 'event') || '-' || substr(md5(new.id::text), 1, 6);
    end if;
  else
    if not public.event_is_privileged() then
      raise exception 'Изменять мероприятия может только администратор';
    end if;
    new.id := old.id;
    new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists events_guard on public.events;
create trigger events_guard
  before insert or update on public.events
  for each row execute function public.events_guard();

-- ---------------------------------------------------------------------------
-- 5. Права (RLS)
-- ---------------------------------------------------------------------------
alter table public.events enable row level security;
alter table public.event_sources enable row level security;
alter table public.event_allowed_domains enable row level security;
alter table public.event_settings enable row level security;
alter table public.event_import_runs enable row level security;
alter table public.event_publish_queue enable row level security;

-- Служебные таблицы закрыты полностью: с ними работает только сервер сайта
revoke all on public.event_sources, public.event_allowed_domains, public.event_settings,
  public.event_import_runs, public.event_publish_queue from anon, authenticated;
revoke all on sequence public.event_publish_queue_id_seq from anon, authenticated;

-- Мероприятия: только публичные колонки
revoke all on public.events from anon, authenticated;
grant select (
  id, slug, title, original_title, summary_ru, language, category, country, province, city,
  venue_name, address, lat, lng, starts_at, ends_at, time_unknown, timezone, visible_until,
  is_free, price_min, price_max, currency, price_text, image_url, image_credit, source_url,
  ticket_url, organizer_name, origin, source_name, moderation_status, moderation_note,
  event_status, archived, created_at, updated_at
) on public.events to anon, authenticated;
-- Что организатор может прислать сам (остальное заполняет триггер)
grant insert (
  title, summary_ru, language, category, province, city, venue_name, address, starts_at, ends_at,
  time_unknown, is_free, price_min, price_max, price_text, image_url, ticket_url, source_url, organizer_name
) on public.events to authenticated;
grant delete on public.events to authenticated;

drop policy if exists "events: public approved" on public.events;
create policy "events: public approved" on public.events
  for select to anon, authenticated
  using (moderation_status = 'approved');

drop policy if exists "events: own submissions" on public.events;
create policy "events: own submissions" on public.events
  for select to authenticated
  using (submitted_by = auth.uid());

drop policy if exists "events: organizer insert" on public.events;
create policy "events: organizer insert" on public.events
  for insert to authenticated
  with check (auth.uid() is not null);

drop policy if exists "events: organizer delete pending" on public.events;
create policy "events: organizer delete pending" on public.events
  for delete to authenticated
  using (submitted_by = auth.uid() and moderation_status in ('pending', 'rejected'));

-- ---------------------------------------------------------------------------
-- 6. Бакет для афиш организаторов (картинки сжимаются в браузере до 1600px JPEG)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('events', 'events', true, 3145728, array['image/jpeg'])
on conflict (id) do update set public = true, file_size_limit = 3145728, allowed_mime_types = array['image/jpeg'];

drop policy if exists "events: public read" on storage.objects;
create policy "events: public read" on storage.objects
  for select using (bucket_id = 'events');

drop policy if exists "events: own folder insert" on storage.objects;
create policy "events: own folder insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'events' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "events: own folder delete" on storage.objects;
create policy "events: own folder delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'events' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------------------------------------------------------------------------
-- 7. Стартовые источники (все ВЫКЛЮЧЕНЫ — включаются в админке)
-- ---------------------------------------------------------------------------
insert into public.event_allowed_domains (domain, note) values
  ('app.ticketmaster.com', 'Ticketmaster Discovery API (нужен бесплатный ключ)'),
  ('datos.madrid.es', 'Открытые данные Ayuntamiento de Madrid, лицензия CC BY 4.0')
on conflict (domain) do nothing;

insert into public.event_sources (name, kind, url, enabled, default_province, notes)
select 'Ticketmaster Discovery API', 'ticketmaster', null, false, null,
       'Бесплатно до 5000 запросов в сутки. Нужна переменная TICKETMASTER_API_KEY на Vercel. Ищет по городам из настроек.'
where not exists (select 1 from public.event_sources where kind = 'ticketmaster');

insert into public.event_sources (name, kind, url, enabled, default_city, default_province, notes)
select 'Мадрид: городская афиша (datos.madrid.es)', 'madrid_open_data',
       'https://datos.madrid.es/dataset/206974-0-agenda-eventos-culturales-100/resource/206974-0-agenda-eventos-culturales-100-json/download/206974-0-agenda-eventos-culturales-100.json', false, 'Madrid', 'Madrid',
       'Открытые данные мэрии Мадрида, ближайшие 100 дней. Лицензия CC BY 4.0 — указываем источник.'
where not exists (select 1 from public.event_sources where kind = 'madrid_open_data');
