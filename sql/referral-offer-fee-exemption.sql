alter table public.offers add column if not exists referral_exempt boolean not null default false;
alter table public.offers alter column fee_amount drop expression;
create or replace function public.set_offer_fee() returns trigger language plpgsql security definer set search_path='' as $$
begin
  new.referral_exempt := false;
  if to_regclass('public.referrals') is not null then
    select exists(select 1 from public.referrals r where r.client_id=new.client_id and r.specialist_id=new.specialist_id) into new.referral_exempt;
  end if;
  new.fee_amount := case when new.referral_exempt then 0 else greatest(10,round(new.price*0.10,2)) end;
  return new;
end $$;
revoke all on function public.set_offer_fee() from public,anon,authenticated;
create trigger set_offer_fee before insert on public.offers for each row execute function public.set_offer_fee();
alter table public.offers add constraint offers_fee_consistent check (fee_amount is not null and fee_amount = case when referral_exempt then 0 else greatest(10,round(price*0.10,2)) end);
create or replace function public.accept_offer(p_offer uuid) returns void language plpgsql security definer set search_path='' as $$
declare r public.requests%rowtype; oid uuid;
begin
 select request_id into oid from public.offers where id=p_offer and client_id=auth.uid();
 if not found then raise exception 'NOT_YOUR_OFFER'; end if;
 select * into r from public.requests where id=oid for update;
 if not found or r.client_id is distinct from auth.uid() or r.status in ('cancelled','rejected','completed','paid') then raise exception 'REQUEST_CLOSED'; end if;
 update public.offers set status=case when referral_exempt and fee_amount=0 then 'paid' else 'accepted' end,
 paid_at=case when referral_exempt and fee_amount=0 then now() else paid_at end
 where id=p_offer and client_id=auth.uid() and specialist_id=r.specialist_id and status in ('sent','accepted') and (not referral_exempt or (stripe_session_id is null and stripe_attempt_id is null));
 if not found then raise exception 'OFFER_NOT_AVAILABLE'; end if;
end $$;
revoke all on function public.accept_offer(uuid) from public,anon;
grant execute on function public.accept_offer(uuid) to authenticated;