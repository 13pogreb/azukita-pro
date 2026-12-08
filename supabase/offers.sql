-- Run after agreements.sql / admin helper setup. No client-side write grants.
begin;
create table if not exists public.offers (
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null references public.requests(id) on delete cascade,
 specialist_id uuid not null references auth.users(id),
 client_id uuid not null references auth.users(id),
 price numeric(12,2) not null check (price > 0),
 event_date date not null,
 details text not null check (char_length(trim(details)) between 1 and 5000),
 deposit_note text not null check (char_length(trim(deposit_note)) between 1 and 2000),
 cancellation_terms text not null check (char_length(trim(cancellation_terms)) between 1 and 2000),
 status text not null default 'sent' check (status in ('sent','accepted','paid','cancelled')),
 fee_amount numeric(12,2) generated always as (greatest(10::numeric, round(price * 0.10, 2))) stored,
 created_at timestamptz not null default now()
);
create index if not exists offers_request_created_idx on public.offers(request_id, created_at);
create unique index if not exists offers_one_active_per_request on public.offers(request_id) where status in ('sent','accepted','paid');
alter table public.offers enable row level security;
revoke all on public.offers from public, anon, authenticated;
grant select on public.offers to authenticated;
drop policy if exists "offers participants read" on public.offers;
create policy "offers participants read" on public.offers for select to authenticated
using (auth.uid() in (client_id,specialist_id) or public.is_current_user_admin());

create or replace function public.send_offer(p_request uuid, p_price numeric, p_event_date date, p_details text, p_deposit_note text, p_cancellation_terms text)
returns uuid language plpgsql security definer set search_path = public as $$
declare r public.requests%rowtype; offer_id uuid;
begin
 select * into r from public.requests where id = p_request for update;
 if not found or auth.uid() is null or r.specialist_id is distinct from auth.uid() or r.client_id is null then
   raise exception 'NOT_YOUR_REQUEST';
 end if;
 if r.status in ('cancelled','rejected','completed','paid') then raise exception 'REQUEST_CLOSED'; end if;
 if p_price is null or p_price <= 0 or p_price > 9999999999.99 or p_price <> round(p_price,2) then raise exception 'INVALID_PRICE'; end if;
 if p_event_date is null then raise exception 'INVALID_DATE'; end if;
 if exists (select 1 from public.offers where request_id = r.id and status in ('accepted','paid')) then raise exception 'OFFER_ALREADY_ACCEPTED'; end if;
 update public.offers set status='cancelled' where request_id=r.id and status='sent';
 insert into public.offers(request_id,specialist_id,client_id,price,event_date,details,deposit_note,cancellation_terms)
 values(r.id,r.specialist_id,r.client_id,p_price,p_event_date,trim(p_details),trim(p_deposit_note),trim(p_cancellation_terms))
 returning id into offer_id;
 return offer_id;
end $$;
revoke all on function public.send_offer(uuid,numeric,date,text,text,text) from public, anon;
grant execute on function public.send_offer(uuid,numeric,date,text,text,text) to authenticated;

create or replace function public.accept_offer(p_offer uuid)
returns void language plpgsql security definer set search_path = public as $$
declare r public.requests%rowtype; oid uuid;
begin
 select request_id into oid from public.offers where id=p_offer and client_id=auth.uid();
 if not found then raise exception 'NOT_YOUR_OFFER'; end if;
 select * into r from public.requests where id=oid for update;
 if not found or r.client_id is distinct from auth.uid() or r.status in ('cancelled','rejected','completed','paid') then raise exception 'REQUEST_CLOSED'; end if;
 update public.offers set status='accepted' where id=p_offer and client_id=auth.uid() and specialist_id=r.specialist_id and status='sent';
 if not found then raise exception 'OFFER_NOT_AVAILABLE'; end if;
end $$;
revoke all on function public.accept_offer(uuid) from public, anon;
grant execute on function public.accept_offer(uuid) to authenticated;
commit;
