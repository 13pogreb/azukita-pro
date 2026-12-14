-- REVIEW BEFORE RUNNING. No user/account records are deleted.
-- Prerequisites: existing profiles, telegram_links, is_current_user_admin(), oauth_onboarding.
-- Run only after reviewing and approving the migration. Installation changes schema/permissions only.
-- INSERT/UPDATE statements inside function bodies run only when the server later invokes the functions.
begin;

-- Keep all existing account roles and add restaurant. Current production role is text.
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('client', 'specialist', 'marketer', 'restaurant'));

create table if not exists public.restaurant_invites (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  restaurant_name text not null check (char_length(btrim(restaurant_name)) between 1 and 120),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  claimed_chat_id bigint,
  claim_hash text unique check (claim_hash ~ '^[0-9a-f]{64}$'),
  claim_expires_at timestamptz,
  redeemed_by uuid references auth.users(id) on delete set null,
  redeemed_at timestamptz,
  check (expires_at > created_at),
  check (redeemed_by is null or redeemed_at is not null)
);
alter table public.restaurant_invites enable row level security;
-- Default deny: neither guests nor users (including admin browser sessions) can read token hashes.
revoke all on public.restaurant_invites from public, anon, authenticated;
grant select, insert, update on public.restaurant_invites to service_role;

-- Server-only, invoked following validation of the Telegram webhook secret.
-- Same Telegram chat can request a fresh short-lived claim; another chat cannot steal a claimed invitation.
create or replace function public.claim_restaurant_invite(p_token_hash text, p_chat_id bigint, p_claim_hash text)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare inv public.restaurant_invites%rowtype;
begin
  if p_chat_id is null or p_chat_id <= 0 or p_claim_hash is null or p_claim_hash !~ '^[0-9a-f]{64}$' then
    return false;
  end if;
  select * into inv from public.restaurant_invites where token_hash = p_token_hash for update;
  if not found or inv.redeemed_at is not null or inv.expires_at <= now()
      or (inv.claimed_chat_id is not null and inv.claimed_chat_id <> p_chat_id) then
    return false;
  end if;
  update public.restaurant_invites
    set claimed_chat_id = p_chat_id, claim_hash = p_claim_hash,
        claim_expires_at = least(expires_at, now() + interval '1 hour')
    where id = inv.id;
  return true;
end;
$$;
revoke all on function public.claim_restaurant_invite(text,bigint,text) from public, anon, authenticated;
grant execute on function public.claim_restaurant_invite(text,bigint,text) to service_role;

-- Server-only; p_user_id comes from verified Supabase auth.getUser(), never the request body.
-- Atomic role assignment, Telegram link, and invitation consumption. Row locks + unique chat prevent races.
create or replace function public.redeem_restaurant_invite(p_claim_hash text, p_user_id uuid)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  inv public.restaurant_invites%rowtype;
  account public.profiles%rowtype;
begin
  if p_user_id is null or p_claim_hash is null then return 'invalid'; end if;
  select * into inv from public.restaurant_invites where claim_hash = p_claim_hash for update;
  if not found or inv.expires_at <= now() or inv.claim_expires_at is null
      or inv.claim_expires_at <= now() or inv.claimed_chat_id is null then
    return 'invalid';
  end if;
  if inv.redeemed_at is not null then
    if inv.redeemed_by = p_user_id
      and exists (select 1 from public.profiles where id = p_user_id and role = 'restaurant' and is_active is true and is_admin is not true)
      and exists (select 1 from public.telegram_links where user_id = p_user_id and chat_id = inv.claimed_chat_id) then
      return 'already_redeemed';
    end if;
    return 'invalid';
  end if;

  select * into account from public.profiles where id = p_user_id for update;
  -- Only active non-admin client accounts can convert; do not silently replace specialist/marketer/admin roles.
  if not found then return 'account_not_eligible'; end if;
  if account.role is distinct from 'client' or account.is_admin is true then
    return 'separate_account_required';
  end if;
  if account.is_active is not true then return 'account_not_eligible'; end if;
  if exists (select 1 from public.oauth_onboarding where user_id = p_user_id) then
    return 'onboarding_required';
  end if;
  if exists (select 1 from public.telegram_links where user_id = p_user_id and chat_id <> inv.claimed_chat_id)
      or exists (select 1 from public.telegram_links where chat_id = inv.claimed_chat_id and user_id <> p_user_id) then
    return 'telegram_conflict';
  end if;

  insert into public.telegram_links (user_id, chat_id)
    values (p_user_id, inv.claimed_chat_id) on conflict do nothing;
  -- On concurrent conflicting bind, no matching row exists. Do not assign restaurant privileges.
  if not exists (select 1 from public.telegram_links where user_id = p_user_id and chat_id = inv.claimed_chat_id) then
    return 'telegram_conflict';
  end if;
  update public.profiles set role = 'restaurant' where id = p_user_id;
  update public.restaurant_invites set redeemed_by = p_user_id, redeemed_at = now() where id = inv.id;
  return 'redeemed';
end;
$$;
revoke all on function public.redeem_restaurant_invite(text,uuid) from public, anon, authenticated;
grant execute on function public.redeem_restaurant_invite(text,uuid) to service_role;

-- Existing protect_profile_privileged_columns trigger remains intact and prevents self-promotion.
-- Keep signup and OAuth role selectors unchanged: restaurant is granted only by the invitation flow.
commit;
