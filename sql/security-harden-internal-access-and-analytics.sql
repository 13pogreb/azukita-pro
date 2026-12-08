-- Keep trigger execution internal; triggers continue to run normally.
revoke execute on function public.check_signup_invite(), public.create_profile_for_new_user(), public.planner_team_check_request(), public.quick_tender_bid_check(), public.requests_loyalty_status() from public, anon, authenticated;
revoke all on table public.internal_secrets from public, anon, authenticated;
-- Bound writes from public analytics RPCs without changing the client API.
create or replace function public.track_profile_event(p_specialist uuid, p_kind text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_specialist is null or p_kind is null or p_kind not in ('view','contact') then return; end if;
  if auth.uid() = p_specialist then return; end if;
  if not exists (select 1 from public.profiles where id=p_specialist and role='specialist' and moderation_status='approved') then return; end if;
  if not pg_try_advisory_xact_lock(hashtextextended('profile_event:' || p_specialist::text || ':' || p_kind, 0)) then return; end if;
  if auth.uid() is not null and exists (select 1 from public.profile_events where specialist_id=p_specialist and kind=p_kind and visitor_id=auth.uid() and created_at > now()-interval '30 minutes') then return; end if;
  if exists (select 1 from public.profile_events where specialist_id=p_specialist and kind=p_kind and created_at > now()-interval '1 minute' offset 59 limit 1) then return; end if;
  insert into public.profile_events(specialist_id,kind,visitor_id) values(p_specialist,p_kind,auth.uid());
end $$;
create or replace function public.track_referral_click(p_specialist uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_specialist is null or not exists (select 1 from public.profiles where id=p_specialist and role='specialist') then return; end if;
  if not pg_try_advisory_xact_lock(hashtextextended('referral_click:' || p_specialist::text, 0)) then return; end if;
  if exists (select 1 from public.referral_clicks where specialist_id=p_specialist and created_at > now()-interval '1 minute' offset 59 limit 1) then return; end if;
  insert into public.referral_clicks(specialist_id) values(p_specialist);
end $$;