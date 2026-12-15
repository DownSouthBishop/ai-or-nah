-- Party Pack: a $4.99 "game night" unlocks the party modes of host mode for one session.
--   elimination: a wrong (or missing) answer puts you out; last ones standing win.
--   teams: the room splits into 2-4 colour teams, scored on their answers.
-- Organisations with a host pass (the Scam Night kit) and admins get the party modes included.

-- Game nights bought and not yet used. Changed only by the webhook, the live function and admins.
alter table players add column party_credits int not null default 0 check (party_credits >= 0);

alter table live_sessions
  add column mode text not null default 'classic' check (mode in ('classic', 'elimination', 'teams')),
  add column teams smallint check (teams between 2 and 4);

alter table live_players
  add column nickname text check (length(nickname) between 1 and 20),
  add column team smallint check (team between 1 and 4),
  add column hidden boolean not null default false; -- the host removed this name from the screen

-- One row per paid Stripe checkout, so a retried webhook never credits twice.
create table party_purchases (
  stripe_session_id text primary key,
  player_id uuid not null references players (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table party_purchases enable row level security;

create function add_party_credit(p_stripe_session text, p_player uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  insert into party_purchases (stripe_session_id, player_id) values (p_stripe_session, p_player) on conflict do nothing;
  if not found then return false; end if; -- already credited
  update players set party_credits = party_credits + 1 where id = p_player;
  return true;
end $$;
revoke execute on function add_party_credit from public, anon, authenticated;

-- Atomically spend one game night; false if there is none.
create function use_party_credit(p_player uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update players set party_credits = party_credits - 1 where id = p_player and party_credits > 0;
  return found;
end $$;
revoke execute on function use_party_credit from public, anon, authenticated;

-- admin_grant gains 'party': p_days is then the number of game nights to add (returns null).
create or replace function admin_grant(p_email text, p_kind text, p_days int) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare v_uid uuid; v_until timestamptz;
begin
  perform require_admin();
  if p_kind not in ('plus', 'host', 'party') then raise exception 'kind must be plus, host or party'; end if;
  if p_days not between 1 and 3660 then raise exception 'amount must be between 1 and 3660'; end if;
  select id into v_uid from auth.users where lower(email) = lower(trim(p_email));
  if v_uid is null then raise exception 'no account uses that email'; end if;
  if p_kind = 'plus' then
    update players set plus_until = greatest(coalesce(plus_until, now()), now()) + make_interval(days => p_days)
      where id = v_uid returning plus_until into v_until;
  elsif p_kind = 'host' then
    update players set host_until = greatest(coalesce(host_until, now()), now()) + make_interval(days => p_days)
      where id = v_uid returning host_until into v_until;
  else
    update players set party_credits = party_credits + p_days where id = v_uid;
  end if;
  insert into admin_audit (user_id, action, entity, entity_id, diff)
    values (auth.uid(), 'grant_' || p_kind, 'players', v_uid::text, jsonb_build_object('amount', p_days, 'until', v_until));
  return v_until;
end $$;
