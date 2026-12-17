-- PR B. Run manually after review, before merging. Existing restaurant_leads untouched.
begin;
create table if not exists public.venue_tenders(
 id uuid primary key default gen_random_uuid(), client_id uuid not null references auth.users(id),
 city text not null check(char_length(city) between 2 and 80), event_date date not null, guests integer not null check(guests between 1 and 20000),
 budget_per_guest numeric(12,2) not null check(budget_per_guest>0 and budget_per_guest<=100000),
 event_type text not null check(event_type in ('День рождения','Свадьба','Юбилей','Корпоратив','Детский праздник','Другое')),
 status text not null default 'open' check(status in ('open','selected')), created_at timestamptz not null default now()
);
create table if not exists public.venue_tender_bids(
 id uuid primary key default gen_random_uuid(), tender_id uuid not null references public.venue_tenders(id),
 restaurant_id uuid not null references public.restaurants(id), price_per_guest numeric(12,2) not null check(price_per_guest>0 and price_per_guest<=100000),
 package_position integer check(package_position between 1 and 3), package_name text, comment text not null default '' check(char_length(comment)<=500),
 created_at timestamptz not null default now(), unique(tender_id,restaurant_id)
);
create table if not exists public.restaurant_bookings(
 id uuid primary key default gen_random_uuid(), restaurant_id uuid not null references public.restaurants(id),
 client_id uuid not null references auth.users(id), tender_id uuid unique references public.venue_tenders(id),
 bid_id uuid unique references public.venue_tender_bids(id), event_date date not null, event_time time not null,
 guests integer not null check(guests between 1 and 20000),
 event_type text not null check(event_type in ('День рождения','Свадьба','Юбилей','Корпоратив','Детский праздник','Другое')),
 client_name text not null check(char_length(trim(client_name)) between 2 and 100),
 telegram text not null check(telegram ~ '^[A-Za-z0-9_]{5,32}$'),
 package_position integer check(package_position between 1 and 3), package_name text,
 price_per_guest numeric(12,2) check(price_per_guest>0 and price_per_guest<=100000),
 status text not null default 'new' check(status in ('new','confirmed','declined','completed','cancelled')),
 confirmed_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 check((tender_id is null)=(bid_id is null))
);
create table if not exists public.restaurant_booking_agreements(
 booking_id uuid not null references public.restaurant_bookings(id),
 request_id uuid not null unique references public.request_agreements(request_id),
 created_at timestamptz not null default now(), primary key(booking_id,request_id)
);
create table if not exists public.restaurant_booking_notifications(
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id),
 kind text not null check(kind in ('booking_new','booking_confirmed','booking_declined','booking_completed','booking_cancelled','venue_new','venue_selected')),
 entity_id uuid not null, created_at timestamptz not null default now(),
 attempted_at timestamptz, attempts integer not null default 0, lease_until timestamptz, lease_token uuid, sent_at timestamptz,
 unique(user_id,kind,entity_id)
);
create index if not exists restaurant_bookings_client_idx on public.restaurant_bookings(client_id,created_at desc);
create index if not exists restaurant_bookings_restaurant_idx on public.restaurant_bookings(restaurant_id,event_date);
create index if not exists venue_tenders_city_idx on public.venue_tenders(lower(city),event_date) where status='open';
create index if not exists restaurant_booking_notifications_pending_idx on public.restaurant_booking_notifications(lease_until,created_at) where sent_at is null;
do $$
declare t text;
begin
 foreach t in array array['venue_tenders','venue_tender_bids','restaurant_bookings','restaurant_booking_agreements','restaurant_booking_notifications','restaurant_reviews'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated',t);
  execute format('grant select,insert,update on public.%I to service_role',t);
 end loop;
 if not exists(select 1 from pg_constraint where conname='restaurant_reviews_booking_fk' and conrelid='public.restaurant_reviews'::regclass) then
  alter table public.restaurant_reviews add constraint restaurant_reviews_booking_fk foreign key(booking_id) references public.restaurant_bookings(id) not valid;
 end if;
 if not exists(select 1 from pg_constraint where conname='restaurant_reviews_comment_length' and conrelid='public.restaurant_reviews'::regclass) then
  alter table public.restaurant_reviews add constraint restaurant_reviews_comment_length check(char_length(comment)<=1000) not valid;
 end if;
end $$;

create or replace function public.restaurant_booking_create(p_id uuid,p_client uuid,p_slug text,p_date date,p_time time,p_guests integer,p_type text,p_name text,p_telegram text,p_package integer)
returns uuid language plpgsql security invoker set search_path='' as $$
declare r public.restaurants%rowtype; pkg public.restaurant_packages%rowtype; existing uuid;
begin
 if not exists(select 1 from public.profiles where id=p_client and role='client' and is_active is true) then raise exception 'Войдите как клиент'; end if;
 if not exists(select 1 from public.telegram_links where user_id=p_client) then raise exception 'Подключите Telegram в личном кабинете'; end if;
 select * into r from public.restaurants where slug=p_slug and status='published' for update;
 if not found or not exists(select 1 from public.profiles where id=r.owner_id and role='restaurant' and is_active is true) then raise exception 'Ресторан недоступен'; end if;
 select id into existing from public.restaurant_bookings where id=p_id and client_id=p_client and restaurant_id=r.id;
 if found then return existing; end if;
 if p_date+p_time <= (now() at time zone 'Europe/Madrid') or p_guests<1 or p_guests>r.capacity_total then raise exception 'Проверьте дату, время и вместимость'; end if;
 if p_package is not null then
  select * into pkg from public.restaurant_packages where restaurant_id=r.id and position=p_package and active;
  if not found or p_guests<pkg.min_guests then raise exception 'Пакет недоступен для этого количества гостей'; end if;
 end if;
 if (select count(*) from public.restaurant_bookings where client_id=p_client and created_at>now()-interval '24 hours')>=10 then raise exception 'Слишком много заявок'; end if;
 insert into public.restaurant_bookings(id,restaurant_id,client_id,event_date,event_time,guests,event_type,client_name,telegram,package_position,package_name,price_per_guest)
 values(p_id,r.id,p_client,p_date,p_time,p_guests,p_type,trim(p_name),p_telegram,p_package,pkg.name,pkg.price_per_person);
 insert into public.restaurant_booking_notifications(user_id,kind,entity_id) values(r.owner_id,'booking_new',p_id) on conflict do nothing;
 return p_id;
end $$;

create or replace function public.restaurant_booking_status(p_owner uuid,p_booking uuid,p_status text)
returns text language plpgsql security invoker set search_path='' as $$
declare b public.restaurant_bookings%rowtype; r public.restaurants%rowtype;
begin
 select * into b from public.restaurant_bookings where id=p_booking for update;
 if not found then raise exception 'Бронь недоступна'; end if;
 select * into r from public.restaurants where id=b.restaurant_id and owner_id=p_owner;
 if not found or not exists(select 1 from public.profiles where id=p_owner and role='restaurant' and is_active is true) then raise exception 'Бронь недоступна'; end if;
 if b.status=p_status then return b.status; end if;
 if not ((b.status='new' and p_status in ('confirmed','declined')) or (b.status='confirmed' and p_status in ('completed','cancelled'))) then raise exception 'Недопустимый статус'; end if;
 if p_status='confirmed' and (b.event_date+b.event_time <= (now() at time zone 'Europe/Madrid') or b.guests>r.capacity_total) then raise exception 'Дата прошла или вместимость изменилась'; end if;
 if p_status='completed' and b.event_date+b.event_time>(now() at time zone 'Europe/Madrid') then raise exception 'Мероприятие ещё не состоялось'; end if;
 update public.restaurant_bookings set status=p_status,confirmed_at=case when p_status='confirmed' then now() else confirmed_at end,updated_at=now() where id=b.id;
 insert into public.restaurant_booking_notifications(user_id,kind,entity_id) values(b.client_id,'booking_'||p_status,b.id) on conflict do nothing;
 return p_status;
end $$;

create or replace function public.restaurant_venue_create(p_id uuid,p_client uuid,p_city text,p_date date,p_guests integer,p_budget numeric,p_type text)
returns uuid language plpgsql security invoker set search_path='' as $$
begin
 perform 1 from public.profiles where id=p_client and role='client' and is_active is true for update;
 if not found then raise exception 'Войдите как клиент'; end if;
 if not exists(select 1 from public.telegram_links where user_id=p_client) then raise exception 'Подключите Telegram в личном кабинете'; end if;
 if exists(select 1 from public.venue_tenders where id=p_id and client_id=p_client) then return p_id; end if;
 if p_date<(now() at time zone 'Europe/Madrid')::date then raise exception 'Укажите будущую дату'; end if;
 if (select count(*) from public.venue_tenders where client_id=p_client and status='open' and event_date>=(now() at time zone 'Europe/Madrid')::date)>=5 then raise exception 'Не более пяти открытых запросов'; end if;
 insert into public.venue_tenders(id,client_id,city,event_date,guests,budget_per_guest,event_type) values(p_id,p_client,trim(p_city),p_date,p_guests,p_budget,p_type);
 insert into public.restaurant_booking_notifications(user_id,kind,entity_id)
 select r.owner_id,'venue_new',p_id from public.restaurants r join public.profiles p on p.id=r.owner_id
 where r.status='published' and p.role='restaurant' and p.is_active is true and lower(trim(r.city))=lower(trim(p_city)) and r.capacity_total>=p_guests
 on conflict do nothing;
 return p_id;
end $$;

create or replace function public.restaurant_venue_bid(p_owner uuid,p_tender uuid,p_price numeric,p_package integer,p_comment text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare t public.venue_tenders%rowtype; r public.restaurants%rowtype; pkg public.restaurant_packages%rowtype; bid uuid;
begin
 select * into t from public.venue_tenders where id=p_tender for update;
 if not found or t.status<>'open' or t.event_date<(now() at time zone 'Europe/Madrid')::date then raise exception 'Запрос закрыт'; end if;
 select * into r from public.restaurants where owner_id=p_owner and status='published';
 if not found or not exists(select 1 from public.profiles where id=p_owner and role='restaurant' and is_active is true) or lower(trim(r.city))<>lower(trim(t.city)) or r.capacity_total<t.guests then raise exception 'Запрос недоступен'; end if;
 if p_package is not null then
  select * into pkg from public.restaurant_packages where restaurant_id=r.id and position=p_package and active;
  if not found or t.guests<pkg.min_guests then raise exception 'Пакет недоступен'; end if;
 end if;
 if char_length(coalesce(p_comment,''))>500 or coalesce(p_comment,'') ~* '(https?://|www\.|t\.me|wa\.me|@[[:alnum:]_]|[[:alnum:]-]+\.[[:alpha:]]{2,}([/[:space:][:punct:]]|$)|(\+?[0-9][[:space:]().-]*){7,})' then raise exception 'Без телефонов и ссылок'; end if;
 if position(lower(r.name) in lower(coalesce(p_comment,'')))>0 then raise exception 'Не указывайте название ресторана'; end if;
 insert into public.venue_tender_bids(tender_id,restaurant_id,price_per_guest,package_position,package_name,comment)
 values(t.id,r.id,p_price,p_package,pkg.name,coalesce(p_comment,''))
 on conflict(tender_id,restaurant_id) do update set price_per_guest=excluded.price_per_guest,package_position=excluded.package_position,package_name=excluded.package_name,comment=excluded.comment
 returning id into bid;
 return bid;
end $$;

create or replace function public.restaurant_venue_choose(p_client uuid,p_tender uuid,p_bid uuid,p_time time,p_name text,p_telegram text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare t public.venue_tenders%rowtype; v public.venue_tender_bids%rowtype; r public.restaurants%rowtype; bid uuid;
begin
 if not exists(select 1 from public.profiles where id=p_client and role='client' and is_active is true) or not exists(select 1 from public.telegram_links where user_id=p_client) then raise exception 'Подключите Telegram в личном кабинете'; end if;
 select * into t from public.venue_tenders where id=p_tender and client_id=p_client for update;
 if not found then raise exception 'Запрос недоступен'; end if;
 if t.status='selected' then
  select id into bid from public.restaurant_bookings where tender_id=t.id and bid_id=p_bid and client_id=p_client;
  if found then return bid; end if;
  raise exception 'Предложение уже выбрано';
 end if;
 select * into v from public.venue_tender_bids where id=p_bid and tender_id=t.id;
 if not found then raise exception 'Предложение недоступно'; end if;
 select * into r from public.restaurants where id=v.restaurant_id and status='published' for update;
 if not found or not exists(select 1 from public.profiles where id=r.owner_id and role='restaurant' and is_active is true) or lower(trim(r.city))<>lower(trim(t.city)) or r.capacity_total<t.guests or t.event_date+p_time<=(now() at time zone 'Europe/Madrid') then raise exception 'Ресторан, дата или вместимость недоступны'; end if;
 insert into public.restaurant_bookings(restaurant_id,client_id,tender_id,bid_id,event_date,event_time,guests,event_type,client_name,telegram,package_position,package_name,price_per_guest,status,confirmed_at)
 values(r.id,p_client,t.id,v.id,t.event_date,p_time,t.guests,t.event_type,trim(p_name),p_telegram,v.package_position,v.package_name,v.price_per_guest,'confirmed',now()) returning id into bid;
 update public.venue_tenders set status='selected' where id=t.id;
 insert into public.restaurant_booking_notifications(user_id,kind,entity_id) values(r.owner_id,'venue_selected',bid),(p_client,'booking_confirmed',bid) on conflict do nothing;
 return bid;
end $$;

create or replace function public.restaurant_booking_review(p_client uuid,p_booking uuid,p_rating integer,p_comment text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare b public.restaurant_bookings%rowtype; rid uuid;
begin
 select * into b from public.restaurant_bookings where id=p_booking and client_id=p_client and status='completed' for update;
 if not found then raise exception 'Отзыв доступен только после завершённой брони'; end if;
 if p_rating not between 1 and 5 or char_length(coalesce(p_comment,''))>1000 then raise exception 'Проверьте оценку и текст'; end if;
 if exists(select 1 from public.restaurant_reviews where booking_id=b.id) then raise exception 'Отзыв уже оставлен'; end if;
 insert into public.restaurant_reviews(restaurant_id,booking_id,client_id,rating,comment,is_published) values(b.restaurant_id,b.id,p_client,p_rating,coalesce(p_comment,''),true) returning id into rid;
 return rid;
end $$;

create or replace function public.restaurant_booking_link_agreement(p_client uuid,p_booking uuid,p_request uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
declare b public.restaurant_bookings%rowtype;
begin
 select * into b from public.restaurant_bookings where id=p_booking and client_id=p_client and status in ('confirmed','completed') for update;
 if not found then raise exception 'Бронь недоступна'; end if;
 if not exists(select 1 from public.request_agreements a join public.requests q on q.id=a.request_id
 where a.request_id=p_request and a.client_id=p_client and q.client_id=p_client and q.specialist_id=a.specialist_id and a.client_signed_at is not null and a.specialist_signed_at is not null and q.status='completed' and q.event_date=b.event_date) then raise exception 'Нужно завершённое подписанное соглашение на эту дату'; end if;
 insert into public.restaurant_booking_agreements(booking_id,request_id) values(b.id,p_request) on conflict do nothing;
 return exists(select 1 from public.restaurant_booking_agreements where booking_id=b.id and request_id=p_request);
end $$;

create or replace function public.restaurant_verified_specialists(p_restaurant uuid)
returns table(specialist_id uuid) language sql security invoker set search_path='' as $$
 select distinct a.specialist_id from public.restaurant_booking_agreements l
 join public.restaurant_bookings b on b.id=l.booking_id and b.status='completed'
 join public.request_agreements a on a.request_id=l.request_id
 join public.requests q on q.id=a.request_id and q.status='completed' and q.client_id=b.client_id and q.specialist_id=a.specialist_id
 where b.restaurant_id=p_restaurant and a.client_id=b.client_id and a.client_signed_at is not null and a.specialist_signed_at is not null and q.event_date=b.event_date;
$$;

create or replace function public.restaurant_booking_claim_notifications(p_limit integer)
returns setof public.restaurant_booking_notifications language sql security invoker set search_path='' as $$
 with ready as (select n.id from public.restaurant_booking_notifications n join public.telegram_links l on l.user_id=n.user_id where n.sent_at is null and (n.lease_until is null or n.lease_until<=now()) and n.attempts<10 order by n.created_at limit least(greatest(p_limit,1),50) for update of n skip locked)
 update public.restaurant_booking_notifications n set lease_until=now()+interval '10 minutes',lease_token=gen_random_uuid(),attempts=n.attempts+1,attempted_at=now() from ready where n.id=ready.id returning n.*;
$$;
create or replace function public.restaurant_booking_ack_notification(p_id uuid,p_token uuid,p_sent boolean)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 update public.restaurant_booking_notifications set sent_at=case when p_sent then now() else null end,lease_token=null,lease_until=case when p_sent then null else now()+interval '1 hour' end where id=p_id and lease_token=p_token and sent_at is null;
 return found;
end $$;
do $$
declare fn text;
begin
 foreach fn in array array['restaurant_booking_create(uuid,uuid,text,date,time,integer,text,text,text,integer)','restaurant_booking_status(uuid,uuid,text)','restaurant_venue_create(uuid,uuid,text,date,integer,numeric,text)','restaurant_venue_bid(uuid,uuid,numeric,integer,text)','restaurant_venue_choose(uuid,uuid,uuid,time,text,text)','restaurant_booking_review(uuid,uuid,integer,text)','restaurant_booking_link_agreement(uuid,uuid,uuid)','restaurant_verified_specialists(uuid)','restaurant_booking_claim_notifications(integer)','restaurant_booking_ack_notification(uuid,uuid,boolean)'] loop
  execute 'revoke all on function public.'||fn||' from public,anon,authenticated';
  execute 'grant execute on function public.'||fn||' to service_role';
 end loop;
end $$;
commit;
