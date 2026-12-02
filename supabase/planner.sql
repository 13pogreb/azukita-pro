-- «Планер праздника» (заход 1): проект праздника, задачи по этапам, бюджет и команда.
-- Выполнить один раз: Supabase → SQL Editor → New query → вставить → Run.
-- Скрипт можно запускать повторно.
--
-- Все данные планера видит и меняет только владелец проекта (клиент, который его создал)
-- и администратор. Специалисты и другие клиенты их не видят.

-- 0. Проекты --------------------------------------------------------------------
-- (функция public.is_current_user_admin() уже есть в базе: её создали скрипты ProKonkurs)
create table if not exists public.planner_projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  occasion text not null default 'wedding'
    check (occasion in ('wedding', 'birthday', 'jubilee', 'kids', 'christening', 'anniversary',
                        'graduation', 'corporate', 'bachelor', 'other')),
  occasion_custom text check (occasion_custom is null or char_length(occasion_custom) <= 80),
  title text not null check (char_length(trim(title)) between 1 and 120),
  event_date date,
  date_note text check (date_note is null or char_length(date_note) <= 120),
  city text check (city is null or char_length(city) <= 120),
  guests_count integer check (guests_count is null or guests_count between 0 and 5000),
  budget_total numeric(12, 2) check (budget_total is null or budget_total >= 0),
  plan_start date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists planner_projects_owner_idx on public.planner_projects (owner_id, created_at desc);
alter table public.planner_projects enable row level security;

create or replace function public.planner_owns(p_project uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.planner_projects pr where pr.id = p_project and pr.owner_id = auth.uid());
$$;

revoke all on function public.planner_owns(uuid) from public, anon;
grant execute on function public.planner_owns(uuid) to authenticated;

revoke all on public.planner_projects from anon;
grant select, insert, update, delete on public.planner_projects to authenticated;

drop policy if exists "planner_projects: owner or admin read" on public.planner_projects;
create policy "planner_projects: owner or admin read"
on public.planner_projects for select to authenticated
using (owner_id = auth.uid() or public.is_current_user_admin());

drop policy if exists "planner_projects: owner insert" on public.planner_projects;
create policy "planner_projects: owner insert"
on public.planner_projects for insert to authenticated
with check (owner_id = auth.uid());

drop policy if exists "planner_projects: owner update" on public.planner_projects;
create policy "planner_projects: owner update"
on public.planner_projects for update to authenticated
using (owner_id = auth.uid())
with check (owner_id = auth.uid());

drop policy if exists "planner_projects: owner delete" on public.planner_projects;
create policy "planner_projects: owner delete"
on public.planner_projects for delete to authenticated
using (owner_id = auth.uid());

-- 1. Задачи -------------------------------------------------------------------
create table if not exists public.planner_tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.planner_projects(id) on delete cascade,
  stage integer not null check (stage between 1 and 10),
  title text not null check (char_length(trim(title)) between 1 and 200),
  hint text check (hint is null or char_length(hint) <= 600),
  due_date date,
  category text,          -- категория специалиста: по ней кнопки «каталог» и «тендер»
  auto_key text,          -- задачи, которые закрываются сами (дата, бюджет, гости)
  link text,              -- подсказка-ссылка на раздел сайта (ProKonkurs, Обучение)
  optional boolean not null default false,
  is_custom boolean not null default false,
  done boolean not null default false,
  done_at timestamptz,
  sort integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists planner_tasks_project_idx on public.planner_tasks (project_id, stage, sort);

-- 2. Статьи бюджета -----------------------------------------------------------
create table if not exists public.planner_budget_items (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.planner_projects(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 120),
  category text,          -- категория специалиста для кнопок «найти» и «тендер»
  planned numeric(12, 2) not null default 0 check (planned >= 0),
  sort integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists planner_budget_items_project_idx on public.planner_budget_items (project_id, sort);

-- 3. Расходы ------------------------------------------------------------------
create table if not exists public.planner_expenses (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.planner_projects(id) on delete cascade,
  item_id uuid references public.planner_budget_items(id) on delete set null,
  title text not null check (char_length(trim(title)) between 1 and 160),
  amount numeric(12, 2) not null check (amount >= 0),
  spent_on date not null default current_date,
  created_at timestamptz not null default now()
);
create index if not exists planner_expenses_project_idx on public.planner_expenses (project_id, spent_on desc);

-- 4. Команда ------------------------------------------------------------------
create table if not exists public.planner_team (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.planner_projects(id) on delete cascade,
  role_key text not null check (char_length(role_key) between 1 and 60),
  label text not null check (char_length(trim(label)) between 1 and 80),
  category text,
  status text not null default 'searching' check (status in ('searching', 'off', 'site', 'own')),
  request_id uuid references public.requests(id) on delete set null,
  contact_name text check (contact_name is null or char_length(contact_name) <= 120),
  contact_phone text check (contact_phone is null or char_length(contact_phone) <= 60),
  price numeric(12, 2) check (price is null or price >= 0),
  note text check (note is null or char_length(note) <= 500),
  sort integer not null default 0,
  created_at timestamptz not null default now(),
  unique (project_id, role_key)
);
create index if not exists planner_team_project_idx on public.planner_team (project_id, sort);

-- 5. Доступ к задачам, бюджету, расходам и команде: только владелец (и чтение админу)
do $$
declare
  t text;
begin
  foreach t in array array['planner_tasks', 'planner_budget_items', 'planner_expenses', 'planner_team'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);

    execute format('drop policy if exists "%s: owner or admin read" on public.%I', t, t);
    execute format(
      'create policy "%s: owner or admin read" on public.%I for select to authenticated
       using (public.planner_owns(project_id) or public.is_current_user_admin())', t, t);

    execute format('drop policy if exists "%s: owner write" on public.%I', t, t);
    execute format(
      'create policy "%s: owner write" on public.%I for all to authenticated
       using (public.planner_owns(project_id))
       with check (public.planner_owns(project_id))', t, t);
  end loop;
end $$;

-- 6. В команду можно привязать только свою заявку (где вы клиент)
create or replace function public.planner_team_check_request()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.request_id is not null and not exists (
    select 1 from public.requests r where r.id = new.request_id and r.client_id = auth.uid()
  ) then
    raise exception 'Можно привязать только свою заявку';
  end if;
  return new;
end;
$$;

drop trigger if exists planner_team_check_request on public.planner_team;
create trigger planner_team_check_request
before insert or update of request_id on public.planner_team
for each row execute function public.planner_team_check_request();

-- 7. Дата изменения проекта
create or replace function public.planner_touch()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists planner_projects_touch on public.planner_projects;
create trigger planner_projects_touch
before update on public.planner_projects
for each row execute function public.planner_touch();
