-- ProKonkurs — рынок конкурсов и сценариев для ведущих.
-- Выполнить один раз: Supabase → SQL Editor → New query → вставить → Run.
-- Скрипт можно запускать повторно.
-- Важно: если вы уже выполнили supabase/courses.sql, после повторного запуска этого файла снова выполните courses.sql.
--
-- Как это работает:
--  • Специалист выкладывает конкурс: название, цена, описание, обложка и ОБЯЗАТЕЛЬНО ссылка на свой Google Диск.
--    Ссылка хранится в отдельной закрытой таблице. Её видят только продавец и администратор,
--    а покупатель — только после того, как продавец подтвердит оплату. Это проверяет сама база.
--  • Покупатель нажимает «Купить» → создаётся заказ и чат по заказу.
--  • Покупатель нажимает «Я оплатил», продавец — «Оплата получена». Сразу после этого покупателю открывается ссылка.
--  • Деньги идут напрямую продавцу. Администратор видит все заказы и комиссию 10%.

-- 1. Товары (конкурсы, сценарии, интерактивы). Публикуются сразу, без модерации.
create table if not exists public.pk_products (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (length(trim(title)) between 3 and 150),
  category text not null default 'Конкурс',
  format text not null default 'Офлайн',
  price numeric(10, 2) not null check (price >= 0),
  currency text not null default 'EUR',
  short_description text,
  description text,
  preview_image_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists pk_products_seller_idx on public.pk_products(seller_id);
alter table public.pk_products enable row level security;
grant select on public.pk_products to anon, authenticated;
grant insert, update, delete on public.pk_products to authenticated;

drop policy if exists "pk_products: public read active" on public.pk_products;
create policy "pk_products: public read active"
on public.pk_products for select
using (is_active);

drop policy if exists "pk_products: own and admin read" on public.pk_products;
create policy "pk_products: own and admin read"
on public.pk_products for select to authenticated
using (seller_id = auth.uid() or public.is_current_user_admin());

drop policy if exists "pk_products: specialist insert" on public.pk_products;
create policy "pk_products: specialist insert"
on public.pk_products for insert to authenticated
with check (
  seller_id = auth.uid()
  and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'specialist')
);

drop policy if exists "pk_products: owner or admin update" on public.pk_products;
create policy "pk_products: owner or admin update"
on public.pk_products for update to authenticated
using (seller_id = auth.uid() or public.is_current_user_admin())
with check (seller_id = auth.uid() or public.is_current_user_admin());

-- Удалять может только администратор (у товара могут быть покупатели). Продавец снимает товар с продажи.
drop policy if exists "pk_products: admin delete" on public.pk_products;
create policy "pk_products: admin delete"
on public.pk_products for delete to authenticated
using (public.is_current_user_admin());

-- 2. Заказы. Создаются и меняют статус только через функции ниже.
create table if not exists public.pk_orders (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.pk_products(id) on delete cascade,
  buyer_id uuid not null references public.profiles(id) on delete cascade,
  seller_id uuid not null references public.profiles(id) on delete cascade,
  product_title text not null,
  price numeric(10, 2) not null,
  currency text not null default 'EUR',
  status text not null default 'pending_payment'
    check (status in ('pending_payment', 'payment_sent', 'paid', 'cancelled')),
  created_at timestamptz not null default now(),
  payment_sent_at timestamptz,
  paid_at timestamptz,
  cancelled_at timestamptz,
  commission_percent numeric(5, 2) not null default 10,
  commission_paid boolean not null default false,
  commission_paid_at timestamptz,
  admin_note text
);
create index if not exists pk_orders_buyer_idx on public.pk_orders(buyer_id);
create index if not exists pk_orders_seller_idx on public.pk_orders(seller_id);
create index if not exists pk_orders_product_idx on public.pk_orders(product_id);
alter table public.pk_orders enable row level security;
revoke all on public.pk_orders from anon;
grant select, update on public.pk_orders to authenticated;

drop policy if exists "pk_orders: participants and admin read" on public.pk_orders;
create policy "pk_orders: participants and admin read"
on public.pk_orders for select to authenticated
using (auth.uid() in (buyer_id, seller_id) or public.is_current_user_admin());

-- Напрямую менять заказ может только администратор (комиссия, заметки)
drop policy if exists "pk_orders: admin update" on public.pk_orders;
create policy "pk_orders: admin update"
on public.pk_orders for update to authenticated
using (public.is_current_user_admin())
with check (public.is_current_user_admin());

-- 3. Ссылки на материалы (Google Диск). Закрытая таблица.
create table if not exists public.pk_product_materials (
  product_id uuid primary key references public.pk_products(id) on delete cascade,
  material_url text not null check (material_url ~* '^https?://'),
  updated_at timestamptz not null default now()
);
alter table public.pk_product_materials enable row level security;
revoke all on public.pk_product_materials from anon;
grant select, insert, update on public.pk_product_materials to authenticated;

drop policy if exists "pk_materials: seller, admin, paid buyer read" on public.pk_product_materials;
create policy "pk_materials: seller, admin, paid buyer read"
on public.pk_product_materials for select to authenticated
using (
  public.is_current_user_admin()
  or exists (select 1 from public.pk_products p where p.id = product_id and p.seller_id = auth.uid())
  or exists (
    select 1 from public.pk_orders o
    where o.product_id = pk_product_materials.product_id
      and o.buyer_id = auth.uid()
      and o.status = 'paid'
  )
);

drop policy if exists "pk_materials: seller or admin write" on public.pk_product_materials;
create policy "pk_materials: seller or admin write"
on public.pk_product_materials for insert to authenticated
with check (
  public.is_current_user_admin()
  or exists (select 1 from public.pk_products p where p.id = product_id and p.seller_id = auth.uid())
);

drop policy if exists "pk_materials: seller or admin update" on public.pk_product_materials;
create policy "pk_materials: seller or admin update"
on public.pk_product_materials for update to authenticated
using (
  public.is_current_user_admin()
  or exists (select 1 from public.pk_products p where p.id = product_id and p.seller_id = auth.uid())
)
with check (
  public.is_current_user_admin()
  or exists (select 1 from public.pk_products p where p.id = product_id and p.seller_id = auth.uid())
);

-- 4. Чат по заказу (отдельно от чатов заявок, чтобы ничего там не сломать).
create table if not exists public.pk_messages (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.pk_orders(id) on delete cascade,
  sender_id uuid references public.profiles(id) on delete set null,
  body text not null check (length(body) between 1 and 4000),
  is_system boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists pk_messages_order_idx on public.pk_messages(order_id, created_at);
alter table public.pk_messages enable row level security;
revoke all on public.pk_messages from anon;
grant select, insert on public.pk_messages to authenticated;

drop policy if exists "pk_messages: participants and admin read" on public.pk_messages;
create policy "pk_messages: participants and admin read"
on public.pk_messages for select to authenticated
using (
  public.is_current_user_admin()
  or exists (
    select 1 from public.pk_orders o
    where o.id = pk_messages.order_id and auth.uid() in (o.buyer_id, o.seller_id)
  )
);

drop policy if exists "pk_messages: participants send" on public.pk_messages;
create policy "pk_messages: participants send"
on public.pk_messages for insert to authenticated
with check (
  sender_id = auth.uid()
  and is_system = false
  and exists (
    select 1 from public.pk_orders o
    where o.id = pk_messages.order_id and auth.uid() in (o.buyer_id, o.seller_id)
  )
);

-- Живые обновления чата
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'pk_messages'
  ) then
    alter publication supabase_realtime add table public.pk_messages;
  end if;
end $$;

-- 5. Сохранение товара вместе со ссылкой (одним действием, без ссылки товар не сохранится).
--    Работает с правами пользователя, поэтому все правила выше действуют.
create or replace function public.pk_save_product(
  p_id uuid,
  p_title text,
  p_category text,
  p_format text,
  p_price numeric,
  p_short_description text,
  p_description text,
  p_preview_image_url text,
  p_material_url text,
  p_is_active boolean
) returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_id uuid;
begin
  if coalesce(trim(p_material_url), '') !~* '^https?://' then
    raise exception 'Укажите ссылку на материал (Google Диск), она должна начинаться с https://';
  end if;

  if p_id is null then
    insert into public.pk_products (seller_id, title, category, format, price, short_description, description, preview_image_url, is_active)
    values (auth.uid(), trim(p_title), p_category, p_format, p_price, p_short_description, p_description, p_preview_image_url, coalesce(p_is_active, true))
    returning id into v_id;
  else
    update public.pk_products set
      title = trim(p_title), category = p_category, format = p_format, price = p_price,
      short_description = p_short_description, description = p_description,
      preview_image_url = p_preview_image_url, is_active = coalesce(p_is_active, true), updated_at = now()
    where id = p_id
    returning id into v_id;
    if v_id is null then raise exception 'Товар не найден или нет прав'; end if;
  end if;

  insert into public.pk_product_materials (product_id, material_url, updated_at)
  values (v_id, trim(p_material_url), now())
  on conflict (product_id) do update set material_url = excluded.material_url, updated_at = now();

  return v_id;
end $$;
grant execute on function public.pk_save_product(uuid, text, text, text, numeric, text, text, text, text, boolean) to authenticated;

-- 6. Покупка: создаёт заказ и первое сообщение в чате.
create or replace function public.pk_create_order(p_product_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_product public.pk_products%rowtype;
  v_order_id uuid;
begin
  if auth.uid() is null then raise exception 'Войдите, чтобы купить'; end if;

  select * into v_product from public.pk_products where id = p_product_id and is_active;
  if not found then raise exception 'Товар не найден или снят с продажи'; end if;
  if v_product.seller_id = auth.uid() then raise exception 'Нельзя купить свой собственный товар'; end if;

  -- Если уже есть незавершённый или оплаченный заказ на этот товар — возвращаем его
  select id into v_order_id from public.pk_orders
  where product_id = p_product_id and buyer_id = auth.uid() and status <> 'cancelled'
  order by created_at desc limit 1;
  if v_order_id is not null then return v_order_id; end if;

  insert into public.pk_orders (product_id, buyer_id, seller_id, product_title, price, currency)
  values (v_product.id, auth.uid(), v_product.seller_id, v_product.title, v_product.price, v_product.currency)
  returning id into v_order_id;

  insert into public.pk_messages (order_id, sender_id, body, is_system)
  values (v_order_id, null,
    '🛒 Новый заказ: «' || v_product.title || '» за ' || v_product.price || ' ' || v_product.currency ||
    E'.\nПродавец, напишите здесь, как удобно принять оплату (номер карты, Bizum, PayPal и т.п.).' ||
    E'\nПокупатель, после перевода нажмите «Я оплатил».', true);

  return v_order_id;
end $$;
revoke all on function public.pk_create_order(uuid) from public, anon;
grant execute on function public.pk_create_order(uuid) to authenticated;

-- 7. Смена статуса заказа: «Я оплатил», «Оплата получена», «Отменить».
create or replace function public.pk_set_order_status(p_order_id uuid, p_action text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.pk_orders%rowtype;
  v_is_admin boolean := public.is_current_user_admin();
  v_msg text;
begin
  select * into v_order from public.pk_orders where id = p_order_id for update;
  if not found then raise exception 'Заказ не найден'; end if;
  if auth.uid() is null or (auth.uid() not in (v_order.buyer_id, v_order.seller_id) and not v_is_admin) then
    raise exception 'Нет доступа к заказу';
  end if;

  if p_action = 'payment_sent' then
    if auth.uid() <> v_order.buyer_id then raise exception 'Отметить оплату может только покупатель'; end if;
    if v_order.status <> 'pending_payment' then raise exception 'Статус заказа уже изменён'; end if;
    update public.pk_orders set status = 'payment_sent', payment_sent_at = now() where id = p_order_id;
    v_msg := '💸 Покупатель отметил, что перевёл оплату. Продавец, проверьте поступление и нажмите «Оплата получена».';

  elsif p_action = 'paid' then
    if auth.uid() <> v_order.seller_id and not v_is_admin then raise exception 'Подтвердить оплату может только продавец'; end if;
    if v_order.status not in ('pending_payment', 'payment_sent') then raise exception 'Статус заказа уже изменён'; end if;
    update public.pk_orders set status = 'paid', paid_at = now(),
      payment_sent_at = coalesce(payment_sent_at, now()) where id = p_order_id;
    v_msg := '✅ Продавец подтвердил оплату. Ссылка на материал открыта покупателю на странице заказа. Спасибо за покупку!';

  elsif p_action = 'cancel' then
    if v_order.status not in ('pending_payment', 'payment_sent') then raise exception 'Оплаченный заказ отменить нельзя'; end if;
    if v_order.status = 'payment_sent' and auth.uid() = v_order.buyer_id and not v_is_admin then
      raise exception 'Вы уже отметили оплату. Если что-то пошло не так, напишите продавцу в чате';
    end if;
    update public.pk_orders set status = 'cancelled', cancelled_at = now() where id = p_order_id;
    v_msg := '❌ Заказ отменён.';

  else
    raise exception 'Неизвестное действие';
  end if;

  insert into public.pk_messages (order_id, sender_id, body, is_system) values (p_order_id, auth.uid(), v_msg, true);
  return p_action;
end $$;
revoke all on function public.pk_set_order_status(uuid, text) from public, anon;
grant execute on function public.pk_set_order_status(uuid, text) to authenticated;
