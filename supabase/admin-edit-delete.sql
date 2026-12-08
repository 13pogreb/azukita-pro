-- Администратор удаляет заявки и быстрые тендеры из админки.
-- Выполнить один раз: Supabase → SQL Editor → New query → вставить → Run.
-- Скрипт можно запускать повторно. Сам по себе он ничего не удаляет —
-- только добавляет две функции, которые вызывает кнопка «Удалить» в админке.
--
-- Редактирование анкет отдельного SQL не требует: в базе уже есть правило
-- «Admins can update any profile», а защита анкет (модерация, служебные поля)
-- пропускает администратора.

-- 1. Удалить одну заявку.
--    Переписка, CRM, договорённости, подтверждения сделки и кэшбэк по заявке
--    удаляются каскадом. Отзыв по этой заявке удаляется тоже (иначе база не даст
--    удалить заявку). Если заявка появилась из тендера, тендер остаётся, просто
--    теряет ссылку на заявку.
create or replace function public.admin_delete_request(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_current_user_admin() then
    raise exception 'Только для администратора';
  end if;

  delete from public.reviews where request_id = p_id;
  delete from public.requests where id = p_id;
end;
$$;

revoke all on function public.admin_delete_request(uuid) from public, anon;
grant execute on function public.admin_delete_request(uuid) to authenticated;

-- 2. Удалить быстрый тендер целиком.
--    Отклики специалистов и контакты клиента удаляются каскадом.
--    Если по тендеру уже выбран исполнитель, созданная заявка остаётся
--    у специалиста и в CRM (её можно удалить отдельно).
create or replace function public.admin_delete_tender(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_current_user_admin() then
    raise exception 'Только для администратора';
  end if;

  update public.quick_tenders set selected_bid_id = null where id = p_id;
  delete from public.quick_tenders where id = p_id;
end;
$$;

revoke all on function public.admin_delete_tender(uuid) from public, anon;
grant execute on function public.admin_delete_tender(uuid) to authenticated;
