-- Preserve existing invite/referral triggers and accept legacy clients without categories.
create or replace function public.create_profile_for_new_user()
returns trigger language plpgsql security definer set search_path to 'public'
as $function$
declare
  r text := coalesce(new.raw_user_meta_data->>'role', 'client');
  selected_categories text;
begin
  if r = 'specialist' then
    select string_agg(c, ', ' order by first_pos) into selected_categories
    from (
      select trim(value) as c, min(pos) as first_pos
      from unnest(string_to_array(left(coalesce(new.raw_user_meta_data->>'category', ''), 4096), ',')) with ordinality as input(value, pos)
      where trim(value) = any(array['Ведущий', 'DJ', 'Фотограф', 'Видеограф', 'Организатор', 'Декоратор', 'Артист', 'Кейтеринг', 'Прокат звука', 'Музыкант', 'Вокалист', 'Саксофонист', 'Кавер-группа', 'Церемониймейстер', 'Контент-мейкер', 'Фотобудка', 'Аэросъёмка', 'Координатор', 'Флорист', 'Прокат декора', 'Площадка', 'Аниматор', 'Фокусник', 'Танцевальное шоу', 'Детские праздники', 'Шоу мыльных пузырей', 'Квизы и игры', 'Кондитер', 'Бармен', 'Кальянный кейтеринг', 'Повар', 'Световое оборудование', 'Технический специалист', 'Прокат мебели', 'Трансфер', 'Прокат транспорта', 'Визажист', 'Стилист', 'Парикмахер']::text[])
      group by trim(value)
    ) valid_categories;
  end if;
  insert into public.profiles (id, email, role, is_active, is_verified, category)
  values (new.id, new.email, r, true, r = 'client', selected_categories)
  on conflict (id) do nothing;
  return new;
end;
$function$;
