begin;
alter table public.profiles add column if not exists phone text, add column if not exists whatsapp text, add column if not exists telegram text, add column if not exists instagram text, add column if not exists contact_email text, add column if not exists work_country text not null default 'España', add column if not exists work_province text, add column if not exists work_cities text[] not null default '{}', add column if not exists nationwide boolean not null default false;
revoke select on public.profiles from public, anon, authenticated;
revoke select (phone,email,whatsapp,telegram,instagram,contact_email) on public.profiles from public, anon, authenticated;
grant select (id,role,full_name,bio,category,location,is_verified,created_at,description,price,avatar_url,gallery,is_active,is_top,portfolio_images,is_admin,moderation_status,moderation_note,moderated_at,work_country,work_province,work_cities,nationwide) on public.profiles to anon,authenticated;
create index if not exists offers_paid_pair_idx on public.offers(client_id,specialist_id) where status='paid';
create index if not exists profiles_work_province_idx on public.profiles(work_province);
create index if not exists profiles_work_cities_idx on public.profiles using gin(work_cities);
create or replace function public.profile_contacts(p_id uuid)
returns table(phone text,whatsapp text,telegram text,instagram text,email text)
language sql stable security definer set search_path = '' as $$
select p.phone,p.whatsapp,p.telegram,p.instagram,coalesce(nullif(p.contact_email,''),p.email)
from public.profiles p
where p.id=p_id and auth.uid() is not null and (
p.id=auth.uid() or public.is_current_user_admin() or exists (
select 1 from public.offers o where o.status='paid' and ((o.client_id=auth.uid() and o.specialist_id=p_id) or (o.specialist_id=auth.uid() and o.client_id=p_id))
));
$$;
revoke all on function public.profile_contacts(uuid) from public,anon;
grant execute on function public.profile_contacts(uuid) to authenticated;
create or replace function public.save_my_contacts(p_phone text,p_whatsapp text,p_telegram text,p_instagram text,p_email text)
returns void language plpgsql security definer set search_path = '' as $$
begin
if auth.uid() is null then raise exception 'Not authenticated'; end if;
if greatest(length(p_phone),length(p_whatsapp),length(p_telegram),length(p_instagram),length(p_email))>254 then raise exception 'Contact too long'; end if;
update public.profiles set phone=nullif(trim(p_phone),''),whatsapp=nullif(trim(p_whatsapp),''),telegram=nullif(trim(p_telegram),''),instagram=nullif(trim(p_instagram),''),contact_email=nullif(trim(p_email),'') where id=auth.uid();
end;
$$;
revoke all on function public.save_my_contacts(text,text,text,text,text) from public,anon;
grant execute on function public.save_my_contacts(text,text,text,text,text) to authenticated;
create or replace function public.mask_unpaid_contact(p_text text) returns text language sql immutable set search_path = '' as $$
select regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(p_text,
'(https?://)?(www\.)?(instagram\.com|instagr\.am|t\.me|telegram\.me|wa\.me|api\.whatsapp\.com|whatsapp\.com)(/[^[:space:]]*)?', '[контакт скрыт до брони]', 'gi'),
'[[:alnum:]._%+-]+@[[:alnum:].-]+\.[[:alpha:]]{2,}', '[контакт скрыт до брони]', 'gi'),
'@[[:alnum:]_.]{2,}', '[контакт скрыт до брони]', 'g'),
'(\+?[0-9][[:space:]().-]*){7,15}', '[контакт скрыт до брони]', 'g'),
'(instagram|инстаграм|telegram|телеграм|whatsapp|ватсап)[[:space:]:]+[[:alnum:]_.+-]+', '[контакт скрыт до брони]', 'gi');
$$;
create or replace function public.mask_message_contacts() returns trigger language plpgsql security definer set search_path = '' as $$
begin
if not exists(select 1 from public.requests r join public.offers o on o.client_id=r.client_id and o.specialist_id=r.specialist_id where r.id=new.request_id and o.status='paid' and new.sender_id in (r.client_id,r.specialist_id)) then
new.body := public.mask_unpaid_contact(new.body);
new.content := public.mask_unpaid_contact(new.content);
end if;
return new;
end;
$$;
revoke all on function public.mask_message_contacts() from public,anon,authenticated;
drop trigger if exists mask_message_contacts on public.messages;
create trigger mask_message_contacts before insert on public.messages for each row execute function public.mask_message_contacts();
-- Legacy request phones must not remain readable by the counterparty.
create schema if not exists private;
create table if not exists private.request_contact_archive(request_id uuid primary key, client_id uuid, phone text);
revoke all on private.request_contact_archive from public,anon,authenticated;
insert into private.request_contact_archive(request_id,client_id,phone)
select id,client_id,client_phone from public.requests where nullif(trim(client_phone),'') is not null on conflict do nothing;
update public.profiles p set phone=x.phone from (select distinct on (client_id) client_id,phone from private.request_contact_archive where client_id is not null order by client_id,request_id) x where p.id=x.client_id and nullif(trim(p.phone),'') is null;
update public.requests set client_phone='' where nullif(trim(client_phone),'') is not null;
create or replace function public.hide_request_phone() returns trigger language plpgsql security definer set search_path='' as $$
begin
if nullif(trim(new.client_phone),'') is not null then
if new.client_id=auth.uid() then update public.profiles set phone=new.client_phone where id=new.client_id and nullif(trim(phone),'') is null; end if;
new.client_phone:='';
end if;
if tg_op='INSERT' then new.message:=public.mask_unpaid_contact(new.message); end if;
return new;
end;
$$;
revoke all on function public.hide_request_phone() from public,anon,authenticated;
drop trigger if exists zz_hide_request_phone on public.requests;
create trigger zz_hide_request_phone before insert or update on public.requests for each row execute function public.hide_request_phone();
commit;
