-- Run manually AFTER the production deployment of PR A is READY.
-- Existing CRON_SECRET must be in Supabase Vault; no secret is written here.
create extension if not exists pg_cron;
create extension if not exists pg_net;
do $$
begin
  if not exists(select 1 from vault.decrypted_secrets where name='CRON_SECRET' and length(decrypted_secret)>=16) then
    raise exception 'CRON_SECRET missing in Supabase Vault';
  end if;
  if not exists(select 1 from cron.job where jobname='azukita-restaurant-campaigns') then
    perform cron.schedule('azukita-restaurant-campaigns','5 * * * *',$job$
      select net.http_get(url:='https://azukita.pro/api/cron/restaurants',
        headers:=jsonb_build_object('Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='CRON_SECRET' limit 1)),
        timeout_milliseconds:=60000);
    $job$);
  end if;
end $$;
