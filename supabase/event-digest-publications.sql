-- Additive, run only after owner approves. No existing event/queue rows changed.
create table if not exists public.event_digest_publications (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('weekend','family','free','language')),
  period_start date not null,
  destination text not null check (destination in ('telegram','instagram')),
  fingerprint text not null,
  event_ids uuid[] not null,
  status text not null check (status in ('sending','sent','failed','unknown')),
  telegram_message_id bigint,
  last_error text,
  created_at timestamptz not null default now(),
  finished_at timestamptz,
  unique (kind, period_start, destination),
  unique (kind, destination, fingerprint)
);
alter table public.event_digest_publications enable row level security;
revoke all on public.event_digest_publications from anon, authenticated;
grant select,insert,update on public.event_digest_publications to service_role;
grant usage,select on sequence public.event_digest_publications_id_seq to service_role;
