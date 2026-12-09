-- AZUKITA Digital для Google Merchant Center.
-- Выполнить один раз ПОСЛЕ supabase/prokonkurs.sql и supabase/courses.sql:
-- Supabase → SQL Editor → New query → вставить → Run. Скрипт можно запускать повторно.
--
-- Что делает:
--  1. Добавлять и менять цифровые товары (kind = 'konkurs', раздел /digital) может только администратор.
--     Курсы «Академии» (kind = 'course') специалисты по-прежнему добавляют сами.
--  2. Новые поля товара для Google: бренд, категория Google, системные требования, дополнительные картинки.
--  3. Таблица оплат через Stripe (digital_purchases). Пишет в неё только сервер (webhook Stripe).

-- 1. Товары AZUKITA Digital — только администратор
drop policy if exists "pk_products: specialist insert" on public.pk_products;
create policy "pk_products: specialist insert"
on public.pk_products for insert to authenticated
with check (
  public.is_current_user_admin()
  or (
    kind = 'course'
    and seller_id = auth.uid()
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'specialist')
  )
);

drop policy if exists "pk_products: owner or admin update" on public.pk_products;
create policy "pk_products: owner or admin update"
on public.pk_products for update to authenticated
using (public.is_current_user_admin() or (seller_id = auth.uid() and kind = 'course'))
with check (public.is_current_user_admin() or (seller_id = auth.uid() and kind = 'course'));

drop policy if exists "pk_materials: seller or admin write" on public.pk_product_materials;
create policy "pk_materials: seller or admin write"
on public.pk_product_materials for insert to authenticated
with check (
  public.is_current_user_admin()
  or exists (select 1 from public.pk_products p where p.id = product_id and p.seller_id = auth.uid() and p.kind = 'course')
);

drop policy if exists "pk_materials: seller or admin update" on public.pk_product_materials;
create policy "pk_materials: seller or admin update"
on public.pk_product_materials for update to authenticated
using (
  public.is_current_user_admin()
  or exists (select 1 from public.pk_products p where p.id = product_id and p.seller_id = auth.uid() and p.kind = 'course')
)
with check (
  public.is_current_user_admin()
  or exists (select 1 from public.pk_products p where p.id = product_id and p.seller_id = auth.uid() and p.kind = 'course')
);

drop policy if exists "pk_materials: seller or admin delete" on public.pk_product_materials;
create policy "pk_materials: seller or admin delete"
on public.pk_product_materials for delete to authenticated
using (
  public.is_current_user_admin()
  or exists (select 1 from public.pk_products p where p.id = product_id and p.seller_id = auth.uid() and p.kind = 'course')
);

-- Покупка через старый чат-заказ для цифровых товаров больше не нужна: их оплачивают через Stripe.
-- Курсы продолжают покупаться через чат, как раньше.
create or replace function public.pk_guard_digital_order()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Сервер (webhook Stripe) создаёт оплаченные заказы сам: у него нет auth.uid()
  if new.product_kind = 'konkurs' and auth.uid() is not null and new.status <> 'paid' then
    raise exception 'Цифровые товары оплачиваются картой на странице товара (кнопка «Купить»).';
  end if;
  return new;
end $$;
drop trigger if exists pk_orders_digital_guard on public.pk_orders;
create trigger pk_orders_digital_guard before insert on public.pk_orders
for each row execute function public.pk_guard_digital_order();

-- 2. Поля для Google Merchant Center
alter table public.pk_products add column if not exists brand text;
alter table public.pk_products add column if not exists google_product_category text;
alter table public.pk_products add column if not exists system_requirements text;
alter table public.pk_products add column if not exists gallery_urls text[] not null default '{}';

-- 3. Оплаты через Stripe
create table if not exists public.digital_purchases (
  id uuid primary key default gen_random_uuid(),
  stripe_session_id text not null unique,
  product_id uuid not null references public.pk_products(id) on delete restrict,
  product_title text not null,
  amount_cents integer not null check (amount_cents > 0),
  currency text not null default 'EUR',
  customer_email text,
  user_id uuid references public.profiles(id) on delete set null,
  order_id uuid references public.pk_orders(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists digital_purchases_product_idx on public.digital_purchases(product_id);
create index if not exists digital_purchases_user_idx on public.digital_purchases(user_id);
alter table public.digital_purchases enable row level security;
revoke all on public.digital_purchases from anon, authenticated;
grant select on public.digital_purchases to authenticated;

drop policy if exists "digital_purchases: admin and buyer read" on public.digital_purchases;
create policy "digital_purchases: admin and buyer read"
on public.digital_purchases for select to authenticated
using (public.is_current_user_admin() or user_id = auth.uid());
