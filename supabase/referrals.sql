-- Реферальная ссылка специалиста: «свой клиент» без комиссии.
--
-- Как работает:
--   • У каждого специалиста есть личная ссылка azukita.../r/<id специалиста>.
--   • Если клиент ВПЕРВЫЕ регистрируется на сайте по этой ссылке, он навсегда становится
--     «своим клиентом» этого специалиста: с заявок между ними комиссия сайта 0%.
--   • Отметить клиента вручную нельзя никому, кроме администратора. Клиент, который уже был
--     на сайте или пришёл из каталога, остаётся клиентом AZUKITA, ссылка на него не действует.
--   • С другими специалистами этот клиент работает как обычно, с комиссией 10%.
--
-- Выполнить один раз: Supabase → SQL Editor → New query → вставить → Run.
-- Скрипт можно запускать повторно.

-- 1. Кто кого привёл -------------------------------------------------------------
create table if not exists public.referrals (
  client_id uuid primary key references auth.users(id) on delete cascade,
  specialist_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists referrals_specialist_idx on public.referrals (specialist_id);

alter table public.referrals enable row level security;
revoke all on public.referrals from anon, authenticated;
grant select on public.referrals to authenticated;
-- Писать может только база (при регистрации) и администратор
grant insert, delete on public.referrals to authenticated;

drop policy if exists "referrals: read own" on public.referrals;
create policy "referrals: read own"
on public.referrals for select to authenticated
using (client_id = auth.uid() or specialist_id = auth.uid() or public.is_current_user_admin());

drop policy if exists "referrals: admin write" on public.referrals;
create policy "referrals: admin write"
on public.referrals for insert to authenticated
with check (public.is_current_user_admin());

drop policy if exists "referrals: admin delete" on public.referrals;
create policy "referrals: admin delete"
on public.referrals for delete to authenticated
using (public.is_current_user_admin());

-- 2. При регистрации клиента по ссылке записываем, кто его привёл ----------------
-- Ссылку сайт передаёт в данных регистрации (ref). Работает только в момент создания аккаунта.
create or replace function public.create_referral_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  ref_text text := new.raw_user_meta_data->>'ref';
  ref_id uuid;
begin
  if coalesce(new.raw_user_meta_data->>'role', 'client') <> 'client' then
    return new;
  end if;
  if ref_text is null or ref_text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return new;
  end if;
  ref_id := ref_text::uuid;
  if ref_id = new.id then
    return new;
  end if;
  if exists (select 1 from public.profiles p where p.id = ref_id and p.role = 'specialist') then
    insert into public.referrals (client_id, specialist_id)
    values (new.id, ref_id)
    on conflict (client_id) do nothing;
  end if;
  return new;
exception when others then
  -- Ошибка со ссылкой не должна мешать регистрации
  return new;
end;
$$;
revoke all on function public.create_referral_for_new_user() from public, anon, authenticated;

drop trigger if exists zz_referral_on_signup on auth.users;
create trigger zz_referral_on_signup
after insert on auth.users
for each row execute function public.create_referral_for_new_user();

-- 3. «Свой ли это клиент» для пары клиент + специалист ----------------------------
create or replace function public.is_own_client(p_client uuid, p_specialist uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.referrals r
    where r.client_id = p_client and r.specialist_id = p_specialist
  );
$$;
revoke all on function public.is_own_client(uuid, uuid) from public, anon;
grant execute on function public.is_own_client(uuid, uuid) to authenticated;

-- 4. Мои приглашённые клиенты (для кабинета специалиста) --------------------------
create or replace function public.my_referred_clients()
returns table (client_id uuid, full_name text, created_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select r.client_id, nullif(trim(p.full_name), ''), r.created_at
  from public.referrals r
  left join public.profiles p on p.id = r.client_id
  where r.specialist_id = auth.uid()
  order by r.created_at desc;
$$;
revoke all on function public.my_referred_clients() from public, anon;
grant execute on function public.my_referred_clients() to authenticated;
