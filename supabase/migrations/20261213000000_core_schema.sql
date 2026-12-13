-- AI or Nah? core schema (build spec, Prompt 1).
-- Security model: the browser never reads items, tells or answers directly.
-- Item content reaches clients only through edge functions running as service_role.

create extension if not exists pgcrypto;

-- ── Enums ────────────────────────────────────────────────────────────────
create type item_type as enum ('photo', 'voice', 'text');
create type question_kind as enum ('ai_or_real', 'scam_or_legit');
create type item_status as enum ('draft', 'review', 'live', 'retired');
create type session_kind as enum ('first', 'daily', 'practice', 'revisit', 'friend');
create type app_role as enum ('admin', 'moderator');

-- ── Content ──────────────────────────────────────────────────────────────
create table tells (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  explanation text not null,
  action_text text not null,
  verified boolean not null default false,
  evidence jsonb,
  created_at timestamptz not null default now()
);

create table items (
  id uuid primary key default gen_random_uuid(),
  type item_type not null,
  question question_kind not null,
  media_path text,
  media_blur_path text,
  text_body text,
  caption text,
  transcript text,
  duration_ms int,
  tell_id uuid references tells (id),
  tell_annotation jsonb,               -- {x_pct, y_pct, label} | {t_ms} | {phrases: []}
  difficulty smallint not null check (difficulty between 1 and 5),
  is_gold boolean not null default false,
  status item_status not null default 'draft',
  provenance jsonb not null,
  retire_after_votes int not null default 500,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  -- Live items need all six provenance keys (the tell check is a trigger: it spans tables).
  constraint live_needs_provenance check (
    status <> 'live'
    or provenance ?& array['source', 'generator', 'verified_by', 'license', 'consent', 'created_on']
  )
);
create index items_live_type_idx on items (type, difficulty) where status = 'live';

create function items_live_needs_verified_tell() returns trigger
language plpgsql as $$
begin
  if new.status = 'live' and not exists (
    select 1 from tells where id = new.tell_id and verified
  ) then
    raise exception 'item % cannot go live without a verified tell', new.id;
  end if;
  return new;
end $$;

create trigger items_verified_tell
  before insert or update of status, tell_id on items
  for each row execute function items_live_needs_verified_tell();

-- RLS on with NO policies: only service_role can ever read answers.
create table item_answers (
  item_id uuid primary key references items (id) on delete cascade,
  correct_answer text not null check (correct_answer in ('ai', 'real', 'scam', 'legit'))
);

create table daily_sets (
  id uuid primary key default gen_random_uuid(),
  day date unique not null,
  number int unique not null
);

create table daily_set_items (
  daily_id uuid not null references daily_sets (id) on delete cascade,
  position smallint not null check (position between 1 and 10),
  item_id uuid not null references items (id),
  primary key (daily_id, position),
  unique (daily_id, item_id)
);
create index daily_set_items_item_idx on daily_set_items (item_id);

-- ── Players ──────────────────────────────────────────────────────────────
create table players (
  id uuid primary key references auth.users (id) on delete cascade,
  handle text unique not null,
  display_name text,
  tz text not null default 'UTC',
  streak int not null default 0,
  best_streak int not null default 0,
  freezes_left int not null default 1,
  freeze_reset_on date,
  last_daily_on date,
  age_confirmed boolean not null default false,
  share_data_opt_in boolean not null default true,
  reminder_on boolean not null default true,
  sound_on boolean not null default true,
  haptics_on boolean not null default true,
  reduce_motion boolean not null default false,
  plus_until timestamptz,
  created_at timestamptz not null default now()
);

-- Every auth user (anonymous included) gets a player row with a random handle.
create function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into players (id, handle)
  values (new.id, 'player_' || substr(replace(new.id::text, '-', ''), 1, 8));
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();

-- ── Play ─────────────────────────────────────────────────────────────────
create table sessions (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references players (id) on delete cascade,
  kind session_kind not null,
  daily_id uuid references daily_sets (id),
  source_session_id uuid references sessions (id),   -- friend rounds: the shared session
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  score smallint,
  total smallint not null,
  share_token text unique
);
create index sessions_player_idx on sessions (player_id, started_at desc);
create unique index sessions_one_daily on sessions (player_id, daily_id) where kind = 'daily';

-- Not in the spec table list, but needed: which items a session serves, in order.
create table session_items (
  session_id uuid not null references sessions (id) on delete cascade,
  position smallint not null,
  item_id uuid not null references items (id),
  primary key (session_id, position),
  unique (session_id, item_id)            -- never the same item twice in a session
);

create table swipes (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references sessions (id) on delete cascade,
  player_id uuid not null references players (id) on delete cascade,
  item_id uuid not null references items (id),
  position smallint not null,
  answer text not null check (answer in ('ai', 'real', 'scam', 'legit')),
  confidence smallint not null check (confidence between 0 and 100),
  latency_ms int not null check (latency_ms >= 0),
  correct boolean not null,
  context session_kind not null,
  created_at timestamptz not null default now(),
  unique (session_id, item_id)            -- makes submit_swipe idempotent
);
create index swipes_player_idx on swipes (player_id, created_at desc);
create index swipes_item_idx on swipes (item_id);

create table item_stats (
  item_id uuid primary key references items (id) on delete cascade,
  votes int not null default 0,
  correct_votes int not null default 0,
  fooled_pct numeric not null default 0,
  avg_confidence numeric not null default 0,
  updated_at timestamptz not null default now()
);

create table player_stats (
  player_id uuid not null references players (id) on delete cascade,
  item_type item_type not null,
  answered int not null default 0,
  correct int not null default 0,
  primary key (player_id, item_type)
);

create table tells_learned (
  player_id uuid not null references players (id) on delete cascade,
  tell_id uuid not null references tells (id),
  learned_at timestamptz not null default now(),
  primary key (player_id, tell_id)
);

-- Aggregates update atomically with each swipe; retire items at their vote cap.
create function swipes_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_votes int;
  v_cap int;
begin
  insert into item_stats as s (item_id, votes, correct_votes, fooled_pct, avg_confidence, updated_at)
  values (new.item_id, 1, new.correct::int, (not new.correct)::int * 100, new.confidence, now())
  on conflict (item_id) do update set
    votes = s.votes + 1,
    correct_votes = s.correct_votes + new.correct::int,
    fooled_pct = round(100.0 * (s.votes + 1 - s.correct_votes - new.correct::int) / (s.votes + 1), 2),
    avg_confidence = round((s.avg_confidence * s.votes + new.confidence) / (s.votes + 1), 2),
    updated_at = now()
  returning votes into v_votes;

  -- Only first, daily and revisit count toward rank and per-type accuracy.
  if new.context in ('first', 'daily', 'revisit') then
    insert into player_stats as p (player_id, item_type, answered, correct)
    select new.player_id, i.type, 1, new.correct::int from items i where i.id = new.item_id
    on conflict (player_id, item_type) do update set
      answered = p.answered + 1,
      correct = p.correct + new.correct::int;
  end if;

  select retire_after_votes into v_cap from items where id = new.item_id;
  if v_votes >= v_cap then
    update items set status = 'retired' where id = new.item_id and status = 'live';
  end if;
  return new;
end $$;

create trigger swipes_stats
  after insert on swipes
  for each row execute function swipes_after_insert();

-- ── Social ───────────────────────────────────────────────────────────────
create table groups (
  id uuid primary key default gen_random_uuid(),
  code text unique not null check (code ~ '^[A-Z0-9]{4,8}$'),
  name text not null check (length(name) between 1 and 40),
  created_by uuid references players (id) on delete set null,
  created_at timestamptz not null default now()
);

create table group_members (
  group_id uuid not null references groups (id) on delete cascade,
  player_id uuid not null references players (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (group_id, player_id)
);
create index group_members_player_idx on group_members (player_id);

create table reports (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references items (id),
  player_id uuid not null references players (id) on delete cascade,
  reason text not null check (reason in ('broken', 'unfair', 'unsafe', 'other')),
  status text not null default 'open',
  created_at timestamptz not null default now()
);

create table user_roles (
  user_id uuid not null references auth.users (id) on delete cascade,
  role app_role not null,
  primary key (user_id, role)
);

create table events (
  id uuid primary key default gen_random_uuid(),
  player_id uuid references players (id) on delete cascade,
  name text not null check (length(name) <= 64),
  props jsonb,
  created_at timestamptz not null default now()
);

-- ── Helpers ──────────────────────────────────────────────────────────────
create function has_role(uid uuid, r app_role) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from user_roles where user_id = uid and role = r)
$$;

create function is_group_member(gid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from group_members where group_id = gid and player_id = auth.uid())
$$;

-- ── Row level security ──────────────────────────────────────────────────
alter table tells enable row level security;
alter table items enable row level security;
alter table item_answers enable row level security;
alter table daily_sets enable row level security;
alter table daily_set_items enable row level security;
alter table players enable row level security;
alter table sessions enable row level security;
alter table session_items enable row level security;
alter table swipes enable row level security;
alter table item_stats enable row level security;
alter table player_stats enable row level security;
alter table tells_learned enable row level security;
alter table groups enable row level security;
alter table group_members enable row level security;
alter table reports enable row level security;
alter table user_roles enable row level security;
alter table events enable row level security;

-- items, tells, item_answers, daily_set_items, session_items, item_stats: no client policies.

create policy daily_sets_read on daily_sets for select to authenticated using (true);

create policy players_own_read on players for select to authenticated using (id = auth.uid());
create policy players_own_update on players for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
-- Column grants: streak, freezes and plus_until change only via edge functions.
revoke update on players from authenticated, anon;
grant update (display_name, tz, age_confirmed, share_data_opt_in, reminder_on, sound_on, haptics_on, reduce_motion)
  on players to authenticated;

create policy sessions_own_read on sessions for select to authenticated using (player_id = auth.uid());
create policy swipes_own_read on swipes for select to authenticated using (player_id = auth.uid());
create policy player_stats_own_read on player_stats for select to authenticated using (player_id = auth.uid());
create policy tells_learned_own_read on tells_learned for select to authenticated using (player_id = auth.uid());

create policy groups_member_read on groups for select to authenticated using (is_group_member(id));
create policy group_members_member_read on group_members for select to authenticated using (is_group_member(group_id));

create policy reports_own_insert on reports for insert to authenticated with check (player_id = auth.uid());
create policy reports_own_read on reports for select to authenticated using (player_id = auth.uid());

create policy events_own_insert on events for insert to authenticated with check (player_id = auth.uid());

create policy user_roles_admin on user_roles for all to authenticated
  using (has_role(auth.uid(), 'admin')) with check (has_role(auth.uid(), 'admin'));

-- ── Group RPCs (security definer, callable by signed-in players) ────────
create function create_group(p_name text) returns table (id uuid, code text)
language plpgsql security definer set search_path = public as $$
declare
  v_code text;
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  loop
    -- 6 chars, no 0/O/1/I so codes read cleanly aloud.
    v_code := (select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '')
               from generate_series(1, 6));
    exit when not exists (select 1 from groups g where g.code = v_code);
  end loop;
  insert into groups (code, name, created_by) values (v_code, trim(p_name), auth.uid()) returning groups.id into v_id;
  insert into group_members (group_id, player_id) values (v_id, auth.uid());
  return query select v_id, v_code;
end $$;

create function join_group(p_code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select g.id into v_id from groups g where g.code = upper(trim(p_code));
  if v_id is null then raise exception 'group not found'; end if;
  insert into group_members (group_id, player_id) values (v_id, auth.uid()) on conflict do nothing;
  return v_id;
end $$;

-- Handles and scores only; never emails or names.
create function get_leaderboard(p_group_id uuid, p_daily_id uuid)
returns table (rank bigint, handle text, score smallint, is_me boolean)
language sql stable security definer set search_path = public as $$
  select rank() over (order by s.score desc, s.finished_at), p.handle, s.score, p.id = auth.uid()
  from group_members m
  join players p on p.id = m.player_id
  join sessions s on s.player_id = m.player_id and s.daily_id = p_daily_id
    and s.kind = 'daily' and s.finished_at is not null
  where m.group_id = p_group_id and is_group_member(p_group_id)
$$;

revoke execute on function create_group, join_group, get_leaderboard from anon, public;
grant execute on function create_group, join_group, get_leaderboard to authenticated;
revoke execute on function has_role, is_group_member, handle_new_user, swipes_after_insert,
  items_live_needs_verified_tell from anon, public;
grant execute on function has_role, is_group_member to authenticated;

-- ── Storage: private media bucket, read only through signed URLs ────────
insert into storage.buckets (id, name, public) values ('media', 'media', false)
on conflict (id) do nothing;
