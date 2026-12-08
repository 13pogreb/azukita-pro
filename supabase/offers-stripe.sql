-- Apply after offers.sql. Stripe state is only writable by service_role.
begin;
alter table public.offers
 add column if not exists stripe_session_id text unique,
 add column if not exists stripe_attempt_id uuid,
 add column if not exists stripe_attempt_at timestamptz,
 add column if not exists paid_at timestamptz;
grant select, update on public.offers to service_role;

-- Confirmation is idempotent and serializes against specialist replacement.
create or replace function public.accept_offer(p_offer uuid)
returns void language plpgsql security definer set search_path = public as $$
declare r public.requests%rowtype; oid uuid;
begin
 select request_id into oid from public.offers where id=p_offer and client_id=auth.uid();
 if not found then raise exception 'NOT_YOUR_OFFER'; end if;
 select * into r from public.requests where id=oid for update;
 if not found or r.client_id is distinct from auth.uid() or r.status in ('cancelled','rejected','completed','paid') then raise exception 'REQUEST_CLOSED'; end if;
 update public.offers set status='accepted' where id=p_offer and client_id=auth.uid() and specialist_id=r.specialist_id and status in ('sent','accepted');
 if not found then raise exception 'OFFER_NOT_AVAILABLE'; end if;
end $$;
revoke all on function public.accept_offer(uuid) from public, anon;
grant execute on function public.accept_offer(uuid) to authenticated;

-- Reserve a durable idempotency key. Reset only after server confirms prior Stripe session expired.
create or replace function public.reserve_offer_checkout(p_offer uuid, p_previous text default null)
returns public.offers language plpgsql security invoker set search_path=public as $$
declare o public.offers%rowtype;
begin
 select * into o from public.offers where id=p_offer for update;
 if not found or o.status <> 'accepted' then raise exception 'OFFER_NOT_AVAILABLE'; end if;
 if o.stripe_attempt_id is null or (p_previous is not null and o.stripe_session_id=p_previous) then
  update public.offers set stripe_attempt_id=gen_random_uuid(), stripe_attempt_at=now(), stripe_session_id=null
    where id=p_offer returning * into o;
 end if;
 return o;
end $$;
revoke all on function public.reserve_offer_checkout(uuid,text) from public, anon, authenticated;
grant execute on function public.reserve_offer_checkout(uuid,text) to service_role;
commit;
