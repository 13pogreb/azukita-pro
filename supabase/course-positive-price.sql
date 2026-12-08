-- Hide existing zero-price courses without deleting them or inventing prices.
begin;
update public.pk_products set is_active = false where kind = 'course' and price < 0.01 and is_active;
alter table public.pk_products drop constraint if exists pk_course_active_positive_price;
alter table public.pk_products add constraint pk_course_active_positive_price check (kind <> 'course' or not is_active or price >= 0.01);
create or replace function public.pk_require_course_price() returns trigger language plpgsql set search_path = public as $$
begin
  if new.kind = 'course' and new.price < 0.01 then
    if TG_OP = 'INSERT' then raise exception 'Укажите стоимость курса больше нуля'; end if;
    if new.price is distinct from old.price or new.kind is distinct from old.kind or new.is_active then raise exception 'Укажите стоимость курса больше нуля'; end if;
  end if;
  return new;
end; $$;
drop trigger if exists pk_require_course_price on public.pk_products;
create trigger pk_require_course_price before insert or update on public.pk_products for each row execute function public.pk_require_course_price();
commit;
