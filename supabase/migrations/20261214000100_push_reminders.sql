-- Daily reminder via web push (issue #1). At most one a day, at the player's usual start time,
-- never on a day they already played, only while Settings > One daily reminder is on.

create table push_subscriptions (
  endpoint text primary key check (endpoint like 'https://%' and length(endpoint) <= 1000),
  player_id uuid not null references players (id) on delete cascade,
  p256dh text not null check (length(p256dh) <= 200),
  auth text not null check (length(auth) <= 100),
  last_sent_on date,
  created_at timestamptz not null default now()
);
create index push_subscriptions_player_idx on push_subscriptions (player_id);
alter table push_subscriptions enable row level security;
-- No client policies: saved through save_push, read only by the sender (service role).

-- A device's subscription belongs to whoever signed in on it last.
create function save_push(p_endpoint text, p_p256dh text, p_auth text) returns void
language sql security definer set search_path = public as $$
  insert into push_subscriptions (endpoint, player_id, p256dh, auth)
  values (p_endpoint, auth.uid(), p_p256dh, p_auth)
  on conflict (endpoint) do update set player_id = excluded.player_id, p256dh = excluded.p256dh, auth = excluded.auth;
$$;
revoke execute on function save_push from public, anon;
grant execute on function save_push to authenticated;

-- Subscriptions due this hour, marked sent in the same statement so a retry can never double-send.
-- Usual time = median local hour of the last 7 daily starts; 7pm until there are any.
create function due_reminders() returns table (endpoint text, p256dh text, auth text)
language sql security definer set search_path = public as $$
  with due as (
    select s.endpoint, (now() at time zone p.tz)::date as local_day
    from push_subscriptions s
    join players p on p.id = s.player_id
    where p.reminder_on
      and s.last_sent_on is distinct from (now() at time zone p.tz)::date
      and extract(hour from now() at time zone p.tz) = coalesce((
        select percentile_disc(0.5) within group (order by extract(hour from e.created_at at time zone p.tz))
        from (select created_at from events where player_id = p.id and name = 'daily_start'
              order by created_at desc limit 7) e), 19)
      and not exists (
        select 1 from sessions x join daily_sets d on d.id = x.daily_id
        where x.player_id = p.id and x.kind = 'daily' and d.day = (now() at time zone p.tz)::date)
  )
  update push_subscriptions s set last_sent_on = due.local_day
  from due where s.endpoint = due.endpoint
  returning s.endpoint, s.p256dh, s.auth;
$$;
revoke execute on function due_reminders from public, anon, authenticated;

-- Hourly: the cron job calls the send_reminders edge function with a shared secret from Vault
-- (vault secret 'push_cron_secret' = function secret PUSH_CRON_SECRET; set outside git).
create extension if not exists pg_net with schema extensions;
select cron.schedule('send-reminders', '5 * * * *', $$
  select net.http_post(
    url := 'https://qqhbgjzntveookubeggz.supabase.co/functions/v1/send_reminders',
    headers := jsonb_build_object('content-type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'push_cron_secret')),
    body := '{}'::jsonb)
$$);
