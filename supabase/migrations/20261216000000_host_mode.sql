-- Host mode ("Scam Night"): one big screen shows the items, phones in the room vote.
-- Everything goes through the `live` edge function (service role); clients have no table access.
-- Answers and tells leave the server only at the reveal, like the rest of the game.

-- A host pass is what an organisation buys (the Scam Night kit). Granted by an admin after payment.
-- Not in the players' column update grant, so players cannot set it themselves.
alter table players add column host_until timestamptz;

create table live_sessions (
  id uuid primary key default gen_random_uuid(),
  code text unique not null check (code ~ '^[A-Z0-9]{6}$'),
  host_id uuid not null references players (id) on delete cascade,
  item_ids uuid[] not null check (cardinality(item_ids) between 1 and 20),
  position int not null default 0,
  phase text not null default 'lobby' check (phase in ('lobby', 'question', 'reveal', 'done')),
  created_at timestamptz not null default now()
);

create table live_players (
  session_id uuid not null references live_sessions (id) on delete cascade,
  player_id uuid not null references players (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (session_id, player_id)
);

-- One vote per phone per item; the first answer is final.
create table live_votes (
  session_id uuid not null references live_sessions (id) on delete cascade,
  player_id uuid not null references players (id) on delete cascade,
  position int not null,
  answer text not null check (answer in ('ai', 'real', 'scam', 'legit')),
  created_at timestamptz not null default now(),
  primary key (session_id, player_id, position)
);
create index live_votes_position_idx on live_votes (session_id, position);

alter table live_sessions enable row level security;
alter table live_players enable row level security;
alter table live_votes enable row level security;

create function is_live_member(sid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from live_players where session_id = sid and player_id = auth.uid())
      or exists (select 1 from live_sessions where id = sid and host_id = auth.uid())
$$;

-- Every phase or item change pings the session's private channel; clients then refetch their
-- own view through the function. The ping carries no answers.
create function notify_live_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform realtime.send(jsonb_build_object('phase', new.phase, 'position', new.position), 'changed', 'live:' || new.id, true);
  return new;
end $$;
revoke execute on function notify_live_change from anon, authenticated, public;

create trigger live_sessions_notify
  after update of phase, position on live_sessions
  for each row execute function notify_live_change();

create policy live_members_receive on realtime.messages for select to authenticated
  using (
    realtime.topic() ~ '^live:[0-9a-f-]{36}$'
    and public.is_live_member(substring(realtime.topic() from 6)::uuid)
  );

-- Enquiries from the Scam Night kit page. Anyone can send one; only admins can read them.
create table leads (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 100),
  org text check (length(org) <= 150),
  email text not null check (length(email) <= 200 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  audience text not null check (audience in ('senior_center', 'faith', 'library', 'employer', 'credit_union', 'other')),
  message text check (length(message) <= 1000),
  created_at timestamptz not null default now()
);
alter table leads enable row level security;
create policy leads_insert on leads for insert to anon, authenticated with check (true);
create policy leads_admin_read on leads for select to authenticated using (has_role(auth.uid(), 'admin'));

-- Admin: grant Plus or a host pass by email (after a gift, a kit purchase or a pilot), audited.
create function admin_grant(p_email text, p_kind text, p_days int) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare v_uid uuid; v_until timestamptz;
begin
  perform require_admin();
  if p_kind not in ('plus', 'host') then raise exception 'kind must be plus or host'; end if;
  if p_days not between 1 and 3660 then raise exception 'days must be between 1 and 3660'; end if;
  select id into v_uid from auth.users where lower(email) = lower(trim(p_email));
  if v_uid is null then raise exception 'no account uses that email'; end if;
  if p_kind = 'plus' then
    update players set plus_until = greatest(coalesce(plus_until, now()), now()) + make_interval(days => p_days)
      where id = v_uid returning plus_until into v_until;
  else
    update players set host_until = greatest(coalesce(host_until, now()), now()) + make_interval(days => p_days)
      where id = v_uid returning host_until into v_until;
  end if;
  insert into admin_audit (user_id, action, entity, entity_id, diff)
    values (auth.uid(), 'grant_' || p_kind, 'players', v_uid::text, jsonb_build_object('days', p_days, 'until', v_until));
  return v_until;
end $$;
revoke execute on function admin_grant from public, anon;
grant execute on function admin_grant to authenticated;
