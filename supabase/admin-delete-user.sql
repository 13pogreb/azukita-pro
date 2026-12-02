-- Полное удаление аккаунта администратором (специалиста или клиента).
-- Раньше админка удаляла только строку в profiles и падала с ошибкой
-- requests_client_id_fkey, если человек сам оставлял заявки другим специалистам.
-- Функция убирает все связанные данные и удаляет сам аккаунт входа (auth.users),
-- чтобы после удаления человек не мог войти в «пустой» кабинет.
--
-- Что происходит с данными:
--  * заявки, которые пришли ЭТОМУ специалисту, удаляются вместе с перепиской;
--  * заявки, которые он сам отправлял ДРУГИМ специалистам, остаются у них
--    (имя и телефон в заявке сохраняются), убираются только его сообщения;
--  * отзывы от него и о нём удаляются;
--  * услуги, товары, тендеры, кэшбэк, CRM, планер удаляются каскадом.

create or replace function public.admin_delete_user(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_current_user_admin() then
    raise exception 'Только для администратора';
  end if;
  if p_id = auth.uid() then
    raise exception 'Нельзя удалить собственный аккаунт администратора';
  end if;

  -- Переписка и заявки, которые пришли этому специалисту
  delete from public.messages
   where request_id in (select id from public.requests where specialist_id = p_id);
  delete from public.requests where specialist_id = p_id;

  -- Его сообщения в чужих заявках; сами заявки остаются у специалистов
  delete from public.messages where sender_id = p_id;
  update public.requests set client_id = null where client_id = p_id;

  delete from public.reviews where client_id = p_id or specialist_id = p_id;

  -- Удаление аккаунта входа каскадом удаляет profiles и остальные связанные таблицы
  delete from auth.users where id = p_id;
  -- На случай профиля без аккаунта входа
  delete from public.profiles where id = p_id;
end;
$$;

revoke all on function public.admin_delete_user(uuid) from public, anon;
grant execute on function public.admin_delete_user(uuid) to authenticated;
