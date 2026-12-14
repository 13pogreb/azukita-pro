-- AZUKITA restaurant public page + subscriptions & campaigns (PR A).
-- Run manually only after review. No existing row is deleted or overwritten.
begin;
create table if not exists public.restaurants (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references public.profiles(id),
  slug text not null unique check(slug ~ '^[a-z0-9][a-z0-9-]{1,54}[a-z0-9]$' and slug not in ('join','new','admin')),
  name text not null check(char_length(trim(name)) between 2 and 120),
  cuisine text not null default '' check(char_length(cuisine)<=150),
  description text not null default '' check(char_length(description)<=3000),
  cover_url text,
  city text not null default '' check(char_length(city)<=80),
  province text not null default '' check(char_length(province)<=80),
  address text not null default '' check(char_length(address)<=300),
  lat double precision check(lat between -90 and 90), lng double precision check(lng between -180 and 180),
  opening_hours text not null default '' check(char_length(opening_hours)<=500),
  links jsonb not null default '[]'::jsonb check(jsonb_typeof(links)='array' and jsonb_array_length(links)<=5),
  capacity_hall int not null default 0 check(capacity_hall between 0 and 10000),
  capacity_terrace int not null default 0 check(capacity_terrace between 0 and 10000),
  capacity_total int not null default 0 check(capacity_total between 0 and 20000 and capacity_total>=greatest(capacity_hall,capacity_terrace) and capacity_total<=capacity_hall+capacity_terrace),
  status text not null default 'draft' check(status in ('draft','published','hidden')),
  published_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check((lat is null)=(lng is null))
);
create table if not exists public.restaurant_photos (
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  position int not null check(position between 1 and 5), url text not null, active boolean not null default true,
  primary key(restaurant_id,position)
);
create table if not exists public.restaurant_packages (
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  position int not null check(position between 1 and 3),
  name text not null check(char_length(trim(name)) between 1 and 120),
  min_guests int not null check(min_guests between 1 and 20000),
  price_per_person numeric(12,2) not null check(price_per_person>0 and price_per_person<=100000),
  includes text not null check(char_length(includes) between 1 and 1200),
  active boolean not null default true, primary key(restaurant_id,position)
);
create table if not exists public.restaurant_settings (
  restaurant_id uuid primary key references public.restaurants(id) on delete cascade,
  plan text not null default 'free' check(plan in ('free','plus')),
  compliment_text text not null default '' check(char_length(compliment_text)<=300)
);
create table if not exists public.restaurant_specialists (
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  specialist_id uuid not null references public.profiles(id), active boolean not null default true,
  primary key(restaurant_id,specialist_id)
);
-- Empty until PR B introduces completed restaurant bookings and a verified review submission flow.
create table if not exists public.restaurant_reviews (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  booking_id uuid not null unique, client_id uuid not null references auth.users(id),
  rating int not null check(rating between 1 and 5), comment text,
  is_published boolean not null default false, created_at timestamptz not null default now()
);
-- Existing event workflow remains intact. Restaurant tag is set only by server.
alter table public.events add column if not exists restaurant_id uuid references public.restaurants(id);
grant select(restaurant_id) on public.events to anon,authenticated;
-- Prevent ordinary event submitters from forging the restaurant badge.
create or replace function public.restaurant_event_guard() returns trigger language plpgsql security invoker set search_path='' as $$
begin
  if current_user in ('anon','authenticated') then
    if tg_op='INSERT' and new.restaurant_id is not null then raise exception 'Restaurant association is server-only'; end if;
    if tg_op='UPDATE' and new.restaurant_id is distinct from old.restaurant_id then raise exception 'Restaurant association is server-only'; end if;
  end if;
  return new;
end $$;
do $$ begin
  if not exists(select 1 from pg_trigger where tgname='restaurant_event_guard' and tgrelid='public.events'::regclass) then
    create trigger restaurant_event_guard before insert or update on public.events for each row execute function public.restaurant_event_guard();
  end if;
end $$;
create index if not exists events_restaurant_idx on public.events(restaurant_id,starts_at) where restaurant_id is not null;

create table if not exists public.restaurant_subscriptions (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  chat_id bigint not null check(chat_id>0), active boolean not null default true,
  subscribed_at timestamptz not null default now(), unsubscribed_at timestamptz,
  compliment_code text not null default upper(substr(replace(gen_random_uuid()::text,'-',''),1,12)),
  compliment_text text not null, redeemed_at timestamptz,
  unique(restaurant_id,chat_id), unique(restaurant_id,compliment_code)
);
create table if not exists public.restaurant_campaigns (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  body text not null default '' check(char_length(body)<=500),
  photo_file_id text check(char_length(photo_file_id)<=500),
  event_id uuid references public.events(id) on delete set null,
  status text not null default 'draft' check(status in ('draft','cancelled','pending','queued','sent','rejected','failed')),
  draft_step text not null default 'text' check(draft_step in ('text','photo','target','confirm')),
  last_update_id bigint, version uuid not null default gen_random_uuid(),
  submitted_at timestamptz, moderated_by uuid references public.profiles(id), moderated_at timestamptz,
  moderation_notified_at timestamptz, sent_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index if not exists restaurant_one_campaign_draft on public.restaurant_campaigns(restaurant_id) where status='draft';
create index if not exists restaurant_campaign_quota_idx on public.restaurant_campaigns(restaurant_id,status,submitted_at,sent_at);
create table if not exists public.restaurant_campaign_recipients (
  campaign_id uuid not null references public.restaurant_campaigns(id) on delete cascade,
  subscription_id uuid not null references public.restaurant_subscriptions(id),
  attempts int not null default 0, lease_until timestamptz, lease_token uuid,
  sent_at timestamptz, suppressed_at timestamptz, failed_at timestamptz,
  primary key(campaign_id,subscription_id)
);
create index if not exists restaurant_campaign_pending_idx on public.restaurant_campaign_recipients(campaign_id,lease_until)
  where sent_at is null and suppressed_at is null and failed_at is null;
create table if not exists public.restaurant_campaign_reports (
  campaign_id uuid not null references public.restaurant_campaigns(id),
  subscription_id uuid not null references public.restaurant_subscriptions(id),
  created_at timestamptz not null default now(), resolved_at timestamptz,
  primary key(campaign_id,subscription_id)
);
-- No browser writes or direct subscriber reads. Public page uses an allowlisted server projection.
do $rls$
declare t text;
begin
  foreach t in array array['restaurants','restaurant_photos','restaurant_packages','restaurant_settings','restaurant_specialists','restaurant_reviews','restaurant_subscriptions','restaurant_campaigns','restaurant_campaign_recipients','restaurant_campaign_reports'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public,anon,authenticated',t);
    execute format('grant select,insert,update on public.%I to service_role',t);
  end loop;
end $rls$;
-- Compressed public restaurant photos. Object uploads only under the signed-in active restaurant owner's folder.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
  values('restaurant-media','restaurant-media',true,5242880,array['image/jpeg','image/webp','image/png'])
  on conflict(id) do nothing;
do $storage$
begin
  if not exists(select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='restaurant media owner insert') then
    create policy "restaurant media owner insert" on storage.objects for insert to authenticated
      with check(bucket_id='restaurant-media' and (storage.foldername(name))[1]=auth.uid()::text
        and exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='restaurant' and p.is_active is true and p.is_admin is not true));
  end if;
end $storage$;

-- All writes use the service role after authenticated owner verification. Lock the profile for first-save races.
create or replace function public.restaurant_save_page(p_owner uuid,p_data jsonb)
returns uuid language plpgsql security invoker set search_path='' as $$
declare r public.restaurants%rowtype; rid uuid; v jsonb; i int; sid uuid; wanted text;
begin
  perform 1 from public.profiles where id=p_owner and role='restaurant' and is_active is true and is_admin is not true for update;
  if not found then raise exception 'Недоступно для этого аккаунта'; end if;
  select * into r from public.restaurants where owner_id=p_owner for update;
  wanted:=case when p_data->>'publish'='true' then 'published' else coalesce(r.status,'draft') end;
  if r.status='hidden' then wanted:='hidden'; end if;
  if r.published_at is not null and r.slug<>p_data->>'slug' then raise exception 'Адрес опубликованной страницы неизменен'; end if;
  if wanted='published' and (coalesce(trim(p_data->>'city'),'')='' or coalesce(trim(p_data->>'address'),'')='' or coalesce(trim(p_data->>'cover_url'),'')='' or coalesce(trim(p_data->>'compliment_text'),'')='') then
    raise exception 'Укажите город, адрес, обложку и комплимент';
  end if;
  if jsonb_array_length(coalesce(p_data->'photos','[]'))>5 or jsonb_array_length(coalesce(p_data->'packages','[]'))>3 or jsonb_array_length(coalesce(p_data->'specialists','[]'))>30 then
    raise exception 'Превышен лимит фото, пакетов или специалистов';
  end if;
  insert into public.restaurants as existing(owner_id,slug,name,cuisine,description,cover_url,city,province,address,lat,lng,opening_hours,links,capacity_hall,capacity_terrace,capacity_total,status,published_at)
  values(p_owner,p_data->>'slug',trim(p_data->>'name'),coalesce(p_data->>'cuisine',''),coalesce(p_data->>'description',''),nullif(p_data->>'cover_url',''),coalesce(p_data->>'city',''),coalesce(p_data->>'province',''),coalesce(p_data->>'address',''),(p_data->>'lat')::double precision,(p_data->>'lng')::double precision,coalesce(p_data->>'opening_hours',''),coalesce(p_data->'links','[]'),coalesce((p_data->>'capacity_hall')::int,0),coalesce((p_data->>'capacity_terrace')::int,0),coalesce((p_data->>'capacity_total')::int,0),wanted,case when wanted='published' then now() else null end)
  on conflict(owner_id) do update set slug=excluded.slug,name=excluded.name,cuisine=excluded.cuisine,description=excluded.description,cover_url=excluded.cover_url,city=excluded.city,province=excluded.province,address=excluded.address,lat=excluded.lat,lng=excluded.lng,opening_hours=excluded.opening_hours,links=excluded.links,capacity_hall=excluded.capacity_hall,capacity_terrace=excluded.capacity_terrace,capacity_total=excluded.capacity_total,status=excluded.status,published_at=coalesce(existing.published_at,excluded.published_at),updated_at=now()
  returning id into rid;
  insert into public.restaurant_settings(restaurant_id,compliment_text) values(rid,coalesce(trim(p_data->>'compliment_text'),''))
    on conflict(restaurant_id) do update set compliment_text=excluded.compliment_text;
  update public.restaurant_photos set active=false where restaurant_id=rid;
  i:=0;
  for v in select value from jsonb_array_elements(coalesce(p_data->'photos','[]')) loop
    i:=i+1;
    insert into public.restaurant_photos(restaurant_id,position,url,active) values(rid,i,v#>>'{}',true)
      on conflict(restaurant_id,position) do update set url=excluded.url,active=true;
  end loop;
  update public.restaurant_packages set active=false where restaurant_id=rid;
  i:=0;
  for v in select value from jsonb_array_elements(coalesce(p_data->'packages','[]')) loop
    i:=i+1;
    insert into public.restaurant_packages(restaurant_id,position,name,min_guests,price_per_person,includes,active)
      values(rid,i,v->>'name',(v->>'min_guests')::int,(v->>'price_per_person')::numeric,v->>'includes',true)
      on conflict(restaurant_id,position) do update set name=excluded.name,min_guests=excluded.min_guests,price_per_person=excluded.price_per_person,includes=excluded.includes,active=true;
  end loop;
  update public.restaurant_specialists set active=false where restaurant_id=rid;
  for sid in select value::uuid from jsonb_array_elements_text(coalesce(p_data->'specialists','[]')) loop
    if not exists(select 1 from public.profiles where id=sid and role='specialist' and moderation_status='approved' and coalesce(is_active,true)) then
      raise exception 'Специалист недоступен';
    end if;
    insert into public.restaurant_specialists(restaurant_id,specialist_id,active) values(rid,sid,true)
      on conflict(restaurant_id,specialist_id) do update set active=true;
  end loop;
  return rid;
end $$;

-- Subscribe or reactivate without regenerating the one-time compliment.
create or replace function public.restaurant_subscribe(p_slug text,p_chat bigint)
returns table(restaurant_id uuid,restaurant_name text,compliment_code text,compliment_text text,redeemed_at timestamptz)
language plpgsql security invoker set search_path='' as $$
declare rid uuid; rname text; offer text;
begin
  select r.id,r.name,s.compliment_text into rid,rname,offer
  from public.restaurants r join public.restaurant_settings s on s.restaurant_id=r.id
  join public.profiles p on p.id=r.owner_id and p.role='restaurant' and p.is_active is true
  where r.slug=p_slug and r.status='published';
  if not found then return; end if;
  return query insert into public.restaurant_subscriptions as sub(restaurant_id,chat_id,compliment_text)
    values(rid,p_chat,offer) on conflict on constraint restaurant_subscriptions_restaurant_id_chat_id_key
    do update set active=true,unsubscribed_at=null
    returning sub.restaurant_id,rname,sub.compliment_code,sub.compliment_text,sub.redeemed_at;
end $$;
create or replace function public.restaurant_redeem_compliment(p_owner uuid,p_code text)
returns boolean language sql security invoker set search_path='' as $$
  with redeemed as (
    update public.restaurant_subscriptions s set redeemed_at=now()
    from public.restaurants r join public.profiles p on p.id=r.owner_id
    where s.restaurant_id=r.id and r.owner_id=p_owner and p.role='restaurant' and p.is_active is true
      and s.compliment_code=upper(trim(p_code)) and s.redeemed_at is null
    returning s.id
  ) select exists(select 1 from redeemed);
$$;

-- Server-side rate limiting with a per-restaurant row lock; rejected/failed campaigns release the slot.
create or replace function public.restaurant_queue_campaign(p_owner uuid,p_campaign uuid)
returns text language plpgsql security invoker set search_path='' as $$
declare r public.restaurants%rowtype; c public.restaurant_campaigns%rowtype; plan_value text; span interval; new_status text;
begin
  select * into r from public.restaurants where owner_id=p_owner and status='published' for update;
  if not found or not exists(select 1 from public.profiles where id=p_owner and role='restaurant' and is_active is true and is_admin is not true) then raise exception 'Опубликуйте страницу ресторана'; end if;
  select * into c from public.restaurant_campaigns where id=p_campaign and restaurant_id=r.id for update;
  if not found then raise exception 'Рассылка не найдена'; end if;
  if c.status<>'draft' then return c.status; end if;
  if c.draft_step<>'confirm' or char_length(trim(c.body)) not between 1 and 500 or c.body ~* '(https?://|www\.|t\.me|wa\.me|@[[:alnum:]_]|[[:alnum:]-]+\.[[:alpha:]]{2,}([/[:space:][:punct:]]|$)|(\+?[0-9][[:space:]().-]*){7,})' then raise exception 'Проверьте текст: без телефонов и ссылок'; end if;
  if c.event_id is not null and not exists(select 1 from public.events where id=c.event_id and restaurant_id=r.id and moderation_status='approved' and archived=false and event_status<>'cancelled' and visible_until>=now()) then raise exception 'Событие недоступно'; end if;
  if not exists(select 1 from public.restaurant_subscriptions where restaurant_id=r.id and active) then raise exception 'Пока нет подписчиков'; end if;
  select plan into plan_value from public.restaurant_settings where restaurant_id=r.id;
  span:=case when plan_value='plus' then interval '7 days' else interval '30 days' end;
  if exists(select 1 from public.restaurant_campaigns where restaurant_id=r.id and id<>c.id and (status in ('pending','queued') or (status='sent' and sent_at>now()-span))) then raise exception 'Лимит рассылок исчерпан или предыдущая ещё обрабатывается'; end if;
  new_status:=case when (select count(*) from public.restaurant_campaigns where restaurant_id=r.id and status='sent')<2 then 'pending' else 'queued' end;
  update public.restaurant_campaigns set status=new_status,submitted_at=now(),updated_at=now() where id=c.id;
  if new_status='queued' then
    insert into public.restaurant_campaign_recipients(campaign_id,subscription_id)
      select c.id,id from public.restaurant_subscriptions where restaurant_id=r.id and active on conflict do nothing;
  end if;
  return new_status;
end $$;
create or replace function public.restaurant_moderate_campaign(p_admin uuid,p_campaign uuid,p_approve boolean)
returns text language plpgsql security invoker set search_path='' as $$
declare c public.restaurant_campaigns%rowtype; r public.restaurants%rowtype; rid uuid;
begin
  if not exists(select 1 from public.profiles where id=p_admin and is_admin is true and is_active is true) then raise exception 'Доступ запрещён'; end if;
  select restaurant_id into rid from public.restaurant_campaigns where id=p_campaign;
  select * into r from public.restaurants where id=rid for update;
  select * into c from public.restaurant_campaigns where id=p_campaign for update;
  if not found then raise exception 'Рассылка не найдена'; end if;
  if c.status<>'pending' then return c.status; end if;
  if p_approve and (r.status<>'published' or not exists(select 1 from public.profiles where id=r.owner_id and role='restaurant' and is_active is true)) then raise exception 'Ресторан недоступен'; end if;
  if p_approve and c.event_id is not null and not exists(select 1 from public.events where id=c.event_id and restaurant_id=r.id and moderation_status='approved' and archived=false and event_status<>'cancelled' and visible_until>=now()) then raise exception 'Событие недоступно'; end if;
  update public.restaurant_campaigns set status=case when p_approve then 'queued' else 'rejected' end,moderated_by=p_admin,moderated_at=now(),updated_at=now() where id=c.id;
  if p_approve then
    insert into public.restaurant_campaign_recipients(campaign_id,subscription_id)
      select c.id,id from public.restaurant_subscriptions where restaurant_id=r.id and active on conflict do nothing;
    if not found then update public.restaurant_campaigns set status='failed' where id=c.id; return 'failed'; end if;
    return 'queued';
  end if;
  return 'rejected';
end $$;

create or replace function public.restaurant_claim_delivery(p_limit int default 20)
returns setof public.restaurant_campaign_recipients language sql security invoker set search_path='' as $$
  with ready as (
    select d.campaign_id,d.subscription_id
    from public.restaurant_campaign_recipients d join public.restaurant_campaigns c on c.id=d.campaign_id
    where c.status='queued' and d.sent_at is null and d.suppressed_at is null and d.failed_at is null and (d.lease_until is null or d.lease_until<=now())
    order by c.submitted_at,d.subscription_id limit least(greatest(coalesce(p_limit,20),1),50) for update of d skip locked
  ) update public.restaurant_campaign_recipients d set lease_until=now()+interval '10 minutes',lease_token=gen_random_uuid(),attempts=d.attempts+1
    from ready where d.campaign_id=ready.campaign_id and d.subscription_id=ready.subscription_id returning d.*;
$$;
create or replace function public.restaurant_finish_delivery(p_campaign uuid,p_subscription uuid,p_token uuid,p_outcome text)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
  -- Serialize finalization; each recipient is marked only after a successful send or deliberate terminal failure.
  perform 1 from public.restaurant_campaigns where id=p_campaign and status='queued' for update;
  if not found or p_outcome not in ('sent','suppressed','failed','retry') then return false; end if;
  update public.restaurant_campaign_recipients
    set sent_at=case when p_outcome='sent' then now() else sent_at end,
        suppressed_at=case when p_outcome='suppressed' then now() else suppressed_at end,
        failed_at=case when p_outcome='failed' or (p_outcome='retry' and attempts>=3) then now() else failed_at end,
        lease_token=null,lease_until=case when p_outcome='retry' then now()+interval '1 hour' else null end
    where campaign_id=p_campaign and subscription_id=p_subscription and lease_token=p_token;
  if not found then return false; end if;
  if not exists(select 1 from public.restaurant_campaign_recipients where campaign_id=p_campaign and sent_at is null and suppressed_at is null and failed_at is null) then
    update public.restaurant_campaigns set status=case when exists(select 1 from public.restaurant_campaign_recipients where campaign_id=p_campaign and sent_at is not null) then 'sent' else 'failed' end,
      sent_at=case when exists(select 1 from public.restaurant_campaign_recipients where campaign_id=p_campaign and sent_at is not null) then now() else null end,updated_at=now()
      where id=p_campaign;
  end if;
  return true;
end $$;
create or replace function public.restaurant_create_event(p_owner uuid,p_data jsonb)
returns uuid language plpgsql security invoker set search_path='' as $$
declare r public.restaurants%rowtype; eid uuid; starts timestamptz;
begin
  select * into r from public.restaurants where owner_id=p_owner and status='published' for update;
  if not found or not exists(select 1 from public.profiles where id=p_owner and role='restaurant' and is_active is true and is_admin is not true) then raise exception 'Сначала опубликуйте страницу'; end if;
  eid:=(p_data->>'id')::uuid;
  if exists(select 1 from public.events where id=eid and restaurant_id=r.id) then return eid; end if;
  if (select count(*) from public.events where restaurant_id=r.id and created_at>now()-interval '24 hours')>=5 then raise exception 'Не более 5 событий за 24 часа'; end if;
  starts:=(p_data->>'starts_at')::timestamptz;
  if starts is null or starts<now() then raise exception 'Укажите будущую дату'; end if;
  insert into public.events(id,restaurant_id,title,summary_ru,category,country,province,city,venue_name,address,lat,lng,starts_at,timezone,origin,submitted_by,moderation_status,approved_at,event_status,organizer_name,image_url,is_free,price_min,currency)
    values(eid,r.id,p_data->>'title',p_data->>'summary',p_data->>'category','España',r.province,r.city,r.name,r.address,r.lat,r.lng,starts,'Europe/Madrid','organizer',p_owner,'approved',now(),'scheduled',r.name,nullif(p_data->>'image_url',''),(p_data->>'is_free')::boolean,(p_data->>'price_min')::numeric,'EUR');
  return eid;
end $$;
do $functions$
declare fn text;
begin
 foreach fn in array array['restaurant_save_page(uuid,jsonb)','restaurant_subscribe(text,bigint)','restaurant_redeem_compliment(uuid,text)','restaurant_queue_campaign(uuid,uuid)','restaurant_moderate_campaign(uuid,uuid,boolean)','restaurant_claim_delivery(integer)','restaurant_finish_delivery(uuid,uuid,uuid,text)','restaurant_create_event(uuid,jsonb)'] loop
   execute 'revoke all on function public.'||fn||' from public,anon,authenticated';
   execute 'grant execute on function public.'||fn||' to service_role';
 end loop;
end $functions$;
-- Temporary celebration enquiries before bookings (PR B). Never create a fictitious specialist order.
create table if not exists public.restaurant_leads (
  id uuid primary key,
  restaurant_id uuid not null references public.restaurants(id),
  restaurant_name text not null,
  event_date date not null,
  guests integer not null check(guests between 1 and 20000),
  event_type text not null check(event_type in ('День рождения','Свадьба','Юбилей','Корпоратив','Детский праздник','Другое')),
  client_name text not null check(char_length(client_name) between 2 and 100),
  telegram text not null check(telegram ~ '^[A-Za-z0-9_]{5,32}$'),
  status text not null default 'new' check(status in ('new','contacted','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists restaurant_leads_created_idx on public.restaurant_leads(restaurant_id,created_at desc);
alter table public.restaurant_leads enable row level security;
revoke all on public.restaurant_leads from public,anon,authenticated;
grant select,insert,update on public.restaurant_leads to service_role;
create or replace function public.restaurant_submit_lead(p_id uuid,p_slug text,p_date date,p_guests integer,p_type text,p_name text,p_telegram text)
returns text language plpgsql security invoker set search_path='' as $$
declare r public.restaurants%rowtype;
begin
  select * into r from public.restaurants where slug=p_slug and status='published' for update;
  if not found or not exists(select 1 from public.profiles where id=r.owner_id and role='restaurant' and is_active is true) then return 'unavailable'; end if;
  if exists(select 1 from public.restaurant_leads where id=p_id and restaurant_id=r.id and lower(telegram)=lower(p_telegram)) then return 'ok'; end if;
  if p_date < (now() at time zone 'Europe/Madrid')::date or (r.capacity_total>0 and p_guests>r.capacity_total) then return 'invalid'; end if;
  if (select count(*) from public.restaurant_leads where restaurant_id=r.id and created_at>now()-interval '24 hours' and lower(telegram)=lower(p_telegram))>=5 or
     (select count(*) from public.restaurant_leads where restaurant_id=r.id and created_at>now()-interval '1 hour')>=100 then return 'rate_limited'; end if;
  insert into public.restaurant_leads(id,restaurant_id,restaurant_name,event_date,guests,event_type,client_name,telegram)
    values(p_id,r.id,r.name,p_date,p_guests,p_type,trim(p_name),p_telegram);
  return 'ok';
end $$;
revoke all on function public.restaurant_submit_lead(uuid,text,date,integer,text,text,text) from public,anon,authenticated;
grant execute on function public.restaurant_submit_lead(uuid,text,date,integer,text,text,text) to service_role;
commit;
