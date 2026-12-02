-- Обучение — онлайн и офлайн курсы от специалистов (ведущие, диджеи, танцы, кальянщики, кейтеринг и т.д.).
-- Выполнить один раз ПОСЛЕ supabase/prokonkurs.sql: Supabase → SQL Editor → New query → вставить → Run.
-- Скрипт можно запускать повторно.
--
-- Курсы живут в тех же таблицах, что и ProKonkurs (pk_products, pk_orders, pk_messages),
-- поэтому покупка, чат, подтверждение оплаты, закрытая ссылка и комиссия 10% работают так же.
--  • kind = 'konkurs' — конкурс ProKonkurs, kind = 'course' — курс из раздела «Обучение».
--  • У курса формат «Онлайн» или «Офлайн» и город.
--  • Ссылка доступа (Google Диск, группа в Telegram, файл с адресом) обязательна для онлайн-курса.
--    Для офлайн-курса её можно не указывать: детали автор напишет в чате заказа.

-- 1. Новые поля
alter table public.pk_products add column if not exists kind text not null default 'konkurs';
alter table public.pk_products add column if not exists city text;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'pk_products_kind_check') then
    alter table public.pk_products add constraint pk_products_kind_check check (kind in ('konkurs', 'course'));
  end if;
end $$;
create index if not exists pk_products_kind_idx on public.pk_products(kind, is_active);

alter table public.pk_orders add column if not exists product_kind text not null default 'konkurs';

-- 2. Сохранение товара или курса вместе со ссылкой.
--    Старую версию функции (без kind и city) убираем, новая принимает те же поля плюс kind и city.
drop function if exists public.pk_save_product(uuid, text, text, text, numeric, text, text, text, text, boolean);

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
  p_is_active boolean,
  p_kind text default 'konkurs',
  p_city text default null
) returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_id uuid;
  v_kind text := coalesce(nullif(trim(p_kind), ''), 'konkurs');
  v_city text := nullif(trim(coalesce(p_city, '')), '');
  v_url text := nullif(trim(coalesce(p_material_url, '')), '');
begin
  if v_kind not in ('konkurs', 'course') then
    raise exception 'Неизвестный тип товара';
  end if;

  if v_kind = 'course' then
    if p_format not in ('Онлайн', 'Офлайн') then
      raise exception 'Выберите формат курса: онлайн или офлайн';
    end if;
    if p_format = 'Офлайн' and v_city is null then
      raise exception 'Укажите город, где проходит офлайн-курс';
    end if;
  end if;

  if v_url is not null and v_url !~* '^https?://' then
    raise exception 'Ссылка должна начинаться с https://';
  end if;
  if v_url is null and not (v_kind = 'course' and p_format = 'Офлайн') then
    raise exception 'Укажите ссылку на материал (Google Диск), она должна начинаться с https://';
  end if;

  if p_id is null then
    insert into public.pk_products (seller_id, kind, title, category, format, city, price, short_description, description, preview_image_url, is_active)
    values (auth.uid(), v_kind, trim(p_title), p_category, p_format, v_city, p_price, p_short_description, p_description, p_preview_image_url, coalesce(p_is_active, true))
    returning id into v_id;
  else
    update public.pk_products set
      title = trim(p_title), category = p_category, format = p_format, city = v_city, price = p_price,
      short_description = p_short_description, description = p_description,
      preview_image_url = p_preview_image_url, is_active = coalesce(p_is_active, true), updated_at = now()
    where id = p_id
    returning id into v_id;
    if v_id is null then raise exception 'Товар не найден или нет прав'; end if;
  end if;

  if v_url is not null then
    insert into public.pk_product_materials (product_id, material_url, updated_at)
    values (v_id, v_url, now())
    on conflict (product_id) do update set material_url = excluded.material_url, updated_at = now();
  else
    delete from public.pk_product_materials where product_id = v_id;
  end if;

  return v_id;
end $$;
grant execute on function public.pk_save_product(uuid, text, text, text, numeric, text, text, text, text, boolean, text, text) to authenticated;

-- Автор офлайн-курса может убрать ссылку (нужно для строки delete выше)
grant delete on public.pk_product_materials to authenticated;
drop policy if exists "pk_materials: seller or admin delete" on public.pk_product_materials;
create policy "pk_materials: seller or admin delete"
on public.pk_product_materials for delete to authenticated
using (
  public.is_current_user_admin()
  or exists (select 1 from public.pk_products p where p.id = product_id and p.seller_id = auth.uid())
);

-- 3. Покупка: то же, что раньше, плюс запоминаем тип (конкурс или курс) и другой текст для курса.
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

  select id into v_order_id from public.pk_orders
  where product_id = p_product_id and buyer_id = auth.uid() and status <> 'cancelled'
  order by created_at desc limit 1;
  if v_order_id is not null then return v_order_id; end if;

  insert into public.pk_orders (product_id, buyer_id, seller_id, product_kind, product_title, price, currency)
  values (v_product.id, auth.uid(), v_product.seller_id, v_product.kind, v_product.title, v_product.price, v_product.currency)
  returning id into v_order_id;

  insert into public.pk_messages (order_id, sender_id, body, is_system)
  values (v_order_id, null,
    case when v_product.kind = 'course' then '🎓 Новая запись на курс: «' else '🛒 Новый заказ: «' end ||
    v_product.title || '» за ' || v_product.price || ' ' || v_product.currency ||
    E'.\nАвтор, напишите здесь, как удобно принять оплату (номер карты, Bizum, PayPal и т.п.).' ||
    E'\nПокупатель, после перевода нажмите «Я оплатил».', true);

  return v_order_id;
end $$;
revoke all on function public.pk_create_order(uuid) from public, anon;
grant execute on function public.pk_create_order(uuid) to authenticated;

-- 4. Смена статуса: то же, что раньше, текст после оплаты подходит и для курса.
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
    v_msg := '💸 Покупатель отметил, что перевёл оплату. Автор, проверьте поступление и нажмите «Оплата получена».';

  elsif p_action = 'paid' then
    if auth.uid() <> v_order.seller_id and not v_is_admin then raise exception 'Подтвердить оплату может только продавец'; end if;
    if v_order.status not in ('pending_payment', 'payment_sent') then raise exception 'Статус заказа уже изменён'; end if;
    update public.pk_orders set status = 'paid', paid_at = now(),
      payment_sent_at = coalesce(payment_sent_at, now()) where id = p_order_id;
    if v_order.product_kind = 'course' then
      v_msg := '✅ Автор подтвердил оплату. Вы записаны на курс! Доступ и детали — на странице заказа и в этом чате.';
    else
      v_msg := '✅ Продавец подтвердил оплату. Ссылка на материал открыта покупателю на странице заказа. Спасибо за покупку!';
    end if;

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
