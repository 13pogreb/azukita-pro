-- Telegram quick tenders. Run once before merging the bot PR.
-- Additive migration: no changes to existing rows. Existing website RPCs/RLS remain intact.
begin;
-- Source flag prevents the website notification endpoint from re-broadcasting a bot tender.
alter table public.quick_tenders add column if not exists telegram_origin boolean not null default false;
create table if not exists public.telegram_tender_drafts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  chat_id bigint not null,
  version uuid not null default gen_random_uuid(),
  step text not null,
  payload jsonb not null default '{}'::jsonb,
  last_update_id bigint not null,
  updated_at timestamptz not null default now(),
  tender_ids uuid[] not null default '{}'
);
alter table public.telegram_tender_drafts enable row level security;
revoke all on public.telegram_tender_drafts from public, anon, authenticated;
grant select, insert, update on public.telegram_tender_drafts to service_role;

create table if not exists public.telegram_tender_deliveries (
  event_key text primary key,
  tender_id uuid not null references public.quick_tenders(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('new_tender','new_bid')),
  bid_id uuid references public.quick_tender_bids(id) on delete cascade,
  available_at timestamptz not null default now(),
  lease_until timestamptz,
  sent_at timestamptz,
  suppressed_at timestamptz,
  digest boolean not null default false
);
alter table public.telegram_tender_deliveries add column if not exists digest boolean not null default false;
create index if not exists telegram_tender_deliveries_pending_idx
  on public.telegram_tender_deliveries(available_at, lease_until)
  where sent_at is null and suppressed_at is null;
alter table public.telegram_tender_deliveries enable row level security;
revoke all on public.telegram_tender_deliveries from public, anon, authenticated;
grant select, insert, update on public.telegram_tender_deliveries to service_role;

-- Per-tender counter and lease for aggregated notifications after the first three.
create table if not exists public.telegram_tender_bid_digest_state (
  tender_id uuid primary key references public.quick_tenders(id) on delete cascade,
  bid_count bigint not null default 0,
  next_digest_at timestamptz,
  lease_until timestamptz,
  lease_token uuid,
  claimed_keys text[] not null default '{}'
);
alter table public.telegram_tender_bid_digest_state enable row level security;
revoke all on public.telegram_tender_bid_digest_state from public, anon, authenticated;
grant select, insert, update on public.telegram_tender_bid_digest_state to service_role;
create index if not exists telegram_tender_digest_pending_idx
  on public.telegram_tender_deliveries(tender_id,available_at)
  where digest and sent_at is null and suppressed_at is null;

-- Exact city match, prioritizing the explicit list of work cities.
create or replace function public.telegram_tender_city_matches(p_city text, p_work_cities text[], p_location text)
returns boolean language sql immutable set search_path = '' as $$
  select case when coalesce(cardinality(p_work_cities),0)>0 then
    exists (select 1 from unnest(p_work_cities) c where lower(trim(c))=lower(trim(p_city)))
  else lower(trim(coalesce(p_location,'')))=lower(trim(p_city)) end;
$$;
revoke all on function public.telegram_tender_city_matches(text,text[],text) from public, anon, authenticated;
grant execute on function public.telegram_tender_city_matches(text,text[],text) to service_role;

-- Publish all selected categories atomically. Locked draft + version = one batch per confirmation.
create or replace function public.telegram_tender_publish(p_user_id uuid,p_chat_id bigint,p_version uuid,p_update_id bigint)
returns uuid[] language plpgsql security invoker set search_path = '' as $$
declare
  d public.telegram_tender_drafts%rowtype;
  p public.profiles%rowtype;
  cats text[];
  cat text;
  ids uuid[] := '{}';
  tid uuid;
  event_day date;
  event_type text;
  city text;
  descr text;
  name_value text;
  phone_value text;
  b numeric;
  expires timestamptz;
begin
  if not exists(select 1 from public.telegram_links l where l.user_id=p_user_id and l.chat_id=p_chat_id) then
    raise exception 'Сначала подключите Telegram';
  end if;
  select * into p from public.profiles where id=p_user_id for update;
  if not found or coalesce(p.role,'') not in ('client','restaurant') or p.is_active is distinct from true or coalesce(p.is_admin,false) then
    raise exception 'Создание тендера доступно клиентам и ресторанам';
  end if;
  select * into d from public.telegram_tender_drafts where user_id=p_user_id and chat_id=p_chat_id for update;
  if not found then raise exception 'Черновик не найден'; end if;
  if d.step='published' then return d.tender_ids; end if;
  if d.version<>p_version or d.step<>'confirm' or d.updated_at<now()-interval '24 hours' then
    raise exception 'Черновик устарел, откройте его заново';
  end if;
  select array(select distinct trim(v) from jsonb_array_elements_text(d.payload->'categories') v) into cats;
  if coalesce(cardinality(cats),0) not between 1 and 5 then raise exception 'Выберите от 1 до 5 категорий'; end if;
  if (select count(*) from public.quick_tenders where client_id=p_user_id and status='open' and expires_at>now())+cardinality(cats)>5 then
    raise exception 'Разрешено не больше 5 открытых тендеров. Отмените ненужные на сайте';
  end if;
  event_day := (d.payload->>'date')::date;
  event_type := trim(coalesce(d.payload->>'eventType',''));
  city := trim(coalesce(d.payload->>'city',''));
  descr := 'Тип мероприятия: '||event_type||E'\n'||trim(coalesce(d.payload->>'description',''));
  name_value := trim(coalesce(nullif(d.payload->>'name',''), p.full_name,''));
  phone_value := trim(coalesce(nullif(d.payload->>'phone',''), p.phone,''));
  if event_day is null or event_day < (now() at time zone 'Europe/Madrid')::date or event_day > (now() at time zone 'Europe/Madrid')::date+interval '2 years' then raise exception 'Проверьте дату мероприятия'; end if;
  if char_length(event_type) not between 1 and 100 or char_length(city) not between 1 and 120 or char_length(trim(coalesce(d.payload->>'description',''))) < 10 or char_length(descr)>1500 then raise exception 'Проверьте тип мероприятия, город и описание'; end if;
  if char_length(name_value) not between 1 and 120 or char_length(phone_value)>40 or char_length(regexp_replace(phone_value,'\D','','g'))<6 then raise exception 'Укажите имя и телефон для связи'; end if;
  expires := least(now()+interval '7 days', ((event_day+1)::timestamp at time zone 'Europe/Madrid'));
  foreach cat in array cats loop
    if not exists(select 1 from public.profiles s where s.role='specialist' and s.moderation_status='approved' and coalesce(s.is_active,true)
      and exists(select 1 from unnest(string_to_array(coalesce(s.category,''),',')) c where trim(c)=cat)) then raise exception 'Категория больше недоступна: %',cat; end if;
    b := round((d.payload->'budgets'->>cat)::numeric,2);
    if b is null or b not between 100 and 1000000 then raise exception 'Бюджет для %: от 100 до 1 000 000 €',cat; end if;
    insert into public.quick_tenders(client_id,category,event_date,location,description,budget,min_price_threshold,expires_at,telegram_origin)
      values(p_user_id,cat,event_day,city,descr,b,ceil(b*0.65),expires,true) returning id into tid;
    insert into public.quick_tender_contacts(tender_id,client_name,client_phone) values(tid,name_value,phone_value);
    ids := array_append(ids,tid);
    -- Respect current TOP/PRO early access (same category-wide test as the website).
    insert into public.telegram_tender_deliveries(event_key,tender_id,recipient_id,kind,available_at)
      select 'tender:'||tid||':'||s.id,tid,s.id,'new_tender',
        case when event_day <= current_date+3
          or exists(select 1 from public.memberships m where m.specialist_id=s.id and (m.top_until>now() or m.pro_until>now()))
          or not exists(select 1 from public.profiles q join public.memberships m on m.specialist_id=q.id
            where q.role='specialist' and q.moderation_status='approved' and coalesce(q.is_active,true)
              and (m.top_until>now() or m.pro_until>now())
              and exists(select 1 from unnest(string_to_array(coalesce(q.category,''),',')) c where trim(c)=cat))
          then now() else now()+interval '24 hours' end
      from public.profiles s join public.telegram_links l on l.user_id=s.id
      where s.id<>p_user_id and s.role='specialist' and s.moderation_status='approved' and coalesce(s.is_active,true)
        and exists(select 1 from unnest(string_to_array(coalesce(s.category,''),',')) c where trim(c)=cat)
        and public.telegram_tender_city_matches(city,s.work_cities,s.location)
      on conflict(event_key) do nothing;
  end loop;
  update public.telegram_tender_drafts set step='published',tender_ids=ids,payload='{}',last_update_id=p_update_id,updated_at=now()
    where user_id=p_user_id;
  return ids;
end $$;
revoke all on function public.telegram_tender_publish(uuid,bigint,uuid,bigint) from public,anon,authenticated;
grant execute on function public.telegram_tender_publish(uuid,bigint,uuid,bigint) to service_role;

-- One queue item per newly inserted bid (not an edit); first three immediate, later aggregated.
-- Both web and Telegram-origin tenders.
-- This security definer trigger is necessary because quick_tender_bid uses its own authenticated RPC.
create or replace function public.telegram_tender_enqueue_bid()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  n bigint;
begin
  -- The upsert serializes concurrent inserts on this tender, without relying on timestamps.
  insert into public.telegram_tender_bid_digest_state as s(tender_id,bid_count)
    values(new.tender_id,1)
    on conflict(tender_id) do update set
      bid_count=s.bid_count+1,
      next_digest_at=case when s.bid_count+1>=4 then coalesce(s.next_digest_at,now()+interval '1 hour') else s.next_digest_at end
    returning bid_count into n;
  insert into public.telegram_tender_deliveries(event_key,tender_id,recipient_id,kind,bid_id,digest)
    select 'bid:'||new.id,t.id,t.client_id,'new_bid',new.id,n>3
    from public.quick_tenders t where t.id=new.tender_id
    on conflict(event_key) do nothing;
  return new;
end $$;
revoke all on function public.telegram_tender_enqueue_bid() from public,anon,authenticated;
do $$ begin
  if not exists(select 1 from pg_trigger where tgrelid='public.quick_tender_bids'::regclass and tgname='telegram_tender_enqueue_bid') then
    create trigger telegram_tender_enqueue_bid after insert on public.quick_tender_bids
      for each row execute function public.telegram_tender_enqueue_bid();
  end if;
end $$;

-- Lease rather than mark sent before delivering. Workers can safely run concurrently.
create or replace function public.telegram_tender_claim_deliveries(p_tender_ids uuid[] default null,p_limit integer default 20)
returns setof public.telegram_tender_deliveries
language sql security invoker set search_path = '' as $$
  with ready as (
    select event_key from public.telegram_tender_deliveries
    where not digest and sent_at is null and suppressed_at is null and available_at<=now()
      and (lease_until is null or lease_until<=now())
      and (p_tender_ids is null or tender_id=any(p_tender_ids))
    order by available_at,event_key limit least(greatest(coalesce(p_limit,20),1),50)
    for update skip locked
  )
  update public.telegram_tender_deliveries d set lease_until=now()+interval '5 minutes'
  from ready where d.event_key=ready.event_key returning d.*;
$$;
revoke all on function public.telegram_tender_claim_deliveries(uuid[],integer) from public,anon,authenticated;
grant execute on function public.telegram_tender_claim_deliveries(uuid[],integer) to service_role;
-- Claim all currently pending additional bids for each eligible tender in a single batch.
-- A full-hour lease also limits retries when the result of a Telegram send is ambiguous.
create or replace function public.telegram_tender_claim_digests(p_tender_ids uuid[] default null,p_limit integer default 20)
returns table(tender_id uuid,recipient_id uuid,lease_token uuid,event_keys text[])
language sql security invoker set search_path = '' as $$
  with ready as (
    select s.tender_id
    from public.telegram_tender_bid_digest_state s
    where s.next_digest_at<=now() and (s.lease_until is null or s.lease_until<=now())
      and (p_tender_ids is null or s.tender_id=any(p_tender_ids))
      and exists(select 1 from public.telegram_tender_deliveries d
        where d.tender_id=s.tender_id and d.digest and d.sent_at is null and d.suppressed_at is null)
    order by s.next_digest_at,s.tender_id
    limit least(greatest(coalesce(p_limit,20),1),50)
    for update skip locked
  ), claimed as (
    update public.telegram_tender_bid_digest_state s
    set lease_until=now()+interval '1 hour',lease_token=gen_random_uuid(),
      claimed_keys=array(select d.event_key from public.telegram_tender_deliveries d
        where d.tender_id=s.tender_id and d.digest and d.sent_at is null and d.suppressed_at is null
        order by d.available_at,d.event_key)
    from ready where s.tender_id=ready.tender_id
    returning s.tender_id,s.lease_token,s.claimed_keys
  )
  select c.tender_id,t.client_id,c.lease_token,c.claimed_keys
  from claimed c join public.quick_tenders t on t.id=c.tender_id
  where cardinality(c.claimed_keys)>0;
$$;
revoke all on function public.telegram_tender_claim_digests(uuid[],integer) from public,anon,authenticated;
grant execute on function public.telegram_tender_claim_digests(uuid[],integer) to service_role;

-- Acknowledge only the exact claimed batch after successful delivery (or intentional suppression).
-- Bids received during a send remain pending for the next digest.
create or replace function public.telegram_tender_finish_digest(p_tender_id uuid,p_token uuid,p_sent boolean)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  keys text[];
begin
  select s.claimed_keys into keys from public.telegram_tender_bid_digest_state s
    where s.tender_id=p_tender_id and s.lease_token=p_token for update;
  if not found then return false; end if;
  update public.telegram_tender_deliveries
    set sent_at=case when p_sent then now() else sent_at end,
        suppressed_at=case when not p_sent then now() else suppressed_at end
    where tender_id=p_tender_id and digest and event_key=any(keys)
      and sent_at is null and suppressed_at is null;
  update public.telegram_tender_bid_digest_state
    set next_digest_at=now()+interval '1 hour',lease_token=null,lease_until=null,claimed_keys='{}'
    where tender_id=p_tender_id;
  return true;
end $$;
revoke all on function public.telegram_tender_finish_digest(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.telegram_tender_finish_digest(uuid,uuid,boolean) to service_role;
commit;
