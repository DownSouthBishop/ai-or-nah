-- Stage 6: item pipeline, admin console data access, scoring and data quality.

-- ── Config ───────────────────────────────────────────────────────────────
create table app_config (key text primary key, value jsonb not null);
alter table app_config enable row level security;
insert into app_config values ('tell_min_gap_pts', '10');

-- ── Columns from the spec ────────────────────────────────────────────────
alter table items
  add column peaks jsonb,
  add column reviewed_by uuid references auth.users (id),
  add column burned boolean not null default false,
  add column safety_checked boolean not null default false,
  add column alt_text text;
alter table players add column flagged boolean not null default false;
alter table sessions add column device_hash text;   -- salted daily hash only; never raw IP or UA
create index sessions_device_idx on sessions (device_hash, started_at) where device_hash is not null;

-- Live needs: provenance (existing check), a verified tell (existing trigger),
-- the safety checklist, and a second admin as reviewer.
-- NOT VALID: enforced on every insert/update from now on; rows already live
-- (the spec's sample items) are not re-checked until they are next written.
alter table items add constraint live_needs_safety check (status <> 'live' or safety_checked) not valid;
alter table items add constraint live_needs_second_admin check (
  status <> 'live' or (reviewed_by is not null and reviewed_by is distinct from created_by)
) not valid;

-- A tell is verified only with measured evidence and a big enough accuracy gap.
create function tells_verified_needs_evidence() returns trigger
language plpgsql as $$
declare v_min numeric;
begin
  if new.verified then
    select (value #>> '{}')::numeric into v_min from app_config where key = 'tell_min_gap_pts';
    if new.evidence is null
       or not new.evidence ?& array['test_set_size', 'accuracy_with_tell', 'accuracy_without_tell', 'date']
       or (new.evidence ->> 'accuracy_with_tell')::numeric - (new.evidence ->> 'accuracy_without_tell')::numeric < coalesce(v_min, 10)
    then
      raise exception 'tell % needs evidence with test_set_size, both accuracies, a date, and a gap of at least % points', new.slug, coalesce(v_min, 10);
    end if;
  end if;
  return new;
end $$;
create trigger tells_evidence before insert or update of verified, evidence on tells
  for each row execute function tells_verified_needs_evidence();

-- ── Audit log of every admin write ──────────────────────────────────────
create table admin_audit (
  id uuid primary key default gen_random_uuid(),
  user_id uuid,
  action text not null,
  entity text not null,
  entity_id text,
  diff jsonb,
  created_at timestamptz not null default now()
);
alter table admin_audit enable row level security;

create function audit_write() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_row jsonb := to_jsonb(coalesce(new, old));
begin
  insert into admin_audit (user_id, action, entity, entity_id, diff)
  values (auth.uid(), tg_op, tg_table_name, coalesce(v_row ->> 'id', v_row ->> 'item_id', v_row ->> 'daily_id'),
          case tg_op when 'UPDATE' then jsonb_build_object('old', to_jsonb(old), 'new', to_jsonb(new))
                     when 'DELETE' then to_jsonb(old) else to_jsonb(new) end);
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array['items', 'item_answers', 'tells', 'daily_sets', 'daily_set_items', 'reports', 'user_roles', 'app_config'] loop
    execute format('create trigger %I_audit after insert or update or delete on %I for each row execute function audit_write()', t, t);
  end loop;
end $$;

-- ── Admin access (every route and write gated by has_role) ──────────────
create policy admin_all on items for all to authenticated using (has_role(auth.uid(), 'admin')) with check (has_role(auth.uid(), 'admin'));
create policy admin_all on item_answers for all to authenticated using (has_role(auth.uid(), 'admin')) with check (has_role(auth.uid(), 'admin'));
create policy admin_all on tells for all to authenticated using (has_role(auth.uid(), 'admin')) with check (has_role(auth.uid(), 'admin'));
create policy admin_all on daily_set_items for all to authenticated using (has_role(auth.uid(), 'admin')) with check (has_role(auth.uid(), 'admin'));
create policy admin_write on daily_sets for all to authenticated using (has_role(auth.uid(), 'admin')) with check (has_role(auth.uid(), 'admin'));
create policy admin_read on item_stats for select to authenticated using (has_role(auth.uid(), 'admin'));
create policy admin_all on reports for all to authenticated using (has_role(auth.uid(), 'admin')) with check (has_role(auth.uid(), 'admin'));
create policy admin_all on hard_attempts for all to authenticated using (has_role(auth.uid(), 'admin')) with check (has_role(auth.uid(), 'admin'));
create policy admin_read on admin_audit for select to authenticated using (has_role(auth.uid(), 'admin'));
create policy admin_all on app_config for all to authenticated using (has_role(auth.uid(), 'admin')) with check (has_role(auth.uid(), 'admin'));
-- hard_levels stays service-role only: secrets are never readable from a browser, admin or not.

create policy admin_media_read on storage.objects for select to authenticated
  using (bucket_id = 'media' and has_role(auth.uid(), 'admin'));
create policy admin_media_write on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and has_role(auth.uid(), 'admin'));
create policy admin_media_update on storage.objects for update to authenticated
  using (bucket_id = 'media' and has_role(auth.uid(), 'admin'));

-- ── Consensus, alerts ───────────────────────────────────────────────────
create table item_consensus (
  item_id uuid primary key references items (id) on delete cascade,
  weighted_ai_share numeric,        -- weighted share answering ai (or scam, for scam-or-legit)
  n_eff numeric,
  hard_case boolean not null default false,
  detector_score numeric check (detector_score between 0 and 1),
  detector_correct boolean,
  updated_at timestamptz not null default now()
);
alter table item_consensus enable row level security;
create policy admin_read on item_consensus for select to authenticated using (has_role(auth.uid(), 'admin'));

create table admin_alerts (
  id uuid primary key default gen_random_uuid(),
  kind text not null,
  item_id uuid references items (id) on delete cascade,
  message text not null,
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);
alter table admin_alerts enable row level security;
create policy admin_all on admin_alerts for all to authenticated using (has_role(auth.uid(), 'admin')) with check (has_role(auth.uid(), 'admin'));

-- ── recompute_stats: nightly scoring and data quality ───────────────────
create function recompute_stats() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_flagged int;
  v_burned int;
begin
  -- 1. Flagging (votes from flagged players carry no weight; they still play normally).
  update players p set flagged = true
  where not p.flagged and (
    -- Too fast to have looked: median latency of the last 50 swipes under 400 ms.
    (select percentile_cont(0.5) within group (order by latency_ms)
       from (select latency_ms from swipes s where s.player_id = p.id order by created_at desc limit 50) x
       having count(*) >= 50) < 400
    -- A device farm: more than 5 accounts behind one salted daily device hash.
    or exists (
      select 1 from sessions s where s.player_id = p.id and s.device_hash is not null
        and (select count(distinct s2.player_id) from sessions s2
             where s2.device_hash = s.device_hash and s2.started_at::date = s.started_at::date) > 5)
  );

  -- Copied answers: wrong-answer patterns correlating above 0.9 with another account over 50+ shared items.
  -- ponytail: pairwise scan, fine to tens of thousands of players; move to a sampled job past that.
  update players p set flagged = true
  where not p.flagged and p.id in (
    select a.player_id from swipes a join swipes b on b.item_id = a.item_id and b.player_id <> a.player_id
    group by a.player_id, b.player_id
    having count(*) >= 50 and corr((not a.correct)::int, (not b.correct)::int) > 0.9
  );
  get diagnostics v_flagged = row_count;

  -- 2. Reliability-weighted consensus. Only opted-in, unflagged players' counted votes.
  with acc as (
    select s.player_id, i.type, avg(s.correct::int)::numeric as accuracy
    from swipes s join items i on i.id = s.item_id
    where s.context in ('first', 'daily', 'revisit')
    group by s.player_id, i.type
  ),
  votes as (
    select s.item_id, s.answer,
      greatest(0.1, least(1, (coalesce(acc.accuracy, 0.5) - 0.5) * 2))
        * case when s.confidence < 35 then 0.5 when s.confidence < 75 then 1.0 else 1.2 end as w
    from swipes s
    join items i on i.id = s.item_id
    join players p on p.id = s.player_id and not p.flagged and p.share_data_opt_in
    left join acc on acc.player_id = s.player_id and acc.type = i.type
  ),
  agg as (
    select item_id,
      sum(w) filter (where answer in ('ai', 'scam')) / nullif(sum(w), 0) as share,
      power(sum(w), 2) / nullif(sum(w * w), 0) as n_eff
    from votes group by item_id
  )
  insert into item_consensus as c (item_id, weighted_ai_share, n_eff, updated_at)
  select item_id, round(share, 4), round(n_eff, 2), now() from agg
  on conflict (item_id) do update set weighted_ai_share = excluded.weighted_ai_share, n_eff = excluded.n_eff, updated_at = now();

  update item_consensus c set hard_case = (
    (c.n_eff >= 30 and (case when a.correct_answer in ('ai', 'scam') then c.weighted_ai_share else 1 - c.weighted_ai_share end) < 0.65)
    or coalesce(c.detector_correct = false, false))
  from item_answers a where a.item_id = c.item_id;

  -- 3. Burn detection: accuracy jumped > 15 points between the first and latest 100 votes (300+ votes).
  with ranked as (
    select item_id, correct,
      row_number() over (partition by item_id order by created_at) as first_n,
      row_number() over (partition by item_id order by created_at desc) as last_n,
      count(*) over (partition by item_id) as total
    from swipes
  ),
  burned as (
    select item_id from ranked where total >= 300
    group by item_id
    having avg(correct::int) filter (where last_n <= 100) - avg(correct::int) filter (where first_n <= 100) > 0.15
  ),
  upd as (
    update items i set burned = true, status = 'retired'
    from burned b where i.id = b.item_id and not i.burned
    returning i.id
  )
  insert into admin_alerts (kind, item_id, message)
  select 'burned', id, 'Accuracy jumped more than 15 points: the tell has probably gone public. Item retired.' from upd;
  get diagnostics v_burned = row_count;

  return jsonb_build_object('flagged', v_flagged, 'burned', v_burned);
end $$;
revoke execute on function recompute_stats from anon, authenticated, public;
select cron.schedule('recompute-stats', '45 0 * * *', $$select public.recompute_stats()$$);

-- ── Admin RPCs ──────────────────────────────────────────────────────────
create function require_admin() returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not has_role(auth.uid(), 'admin') then raise exception 'admin only'; end if;
end $$;

-- Detector baseline upload: [{item_id, detector_score}], 1 = the detector says AI (or scam).
create function set_detector_scores(p_rows jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare v_n int;
begin
  perform require_admin();
  insert into item_consensus as c (item_id, detector_score, detector_correct)
  select (r ->> 'item_id')::uuid, (r ->> 'detector_score')::numeric,
         ((r ->> 'detector_score')::numeric >= 0.5) = (a.correct_answer in ('ai', 'scam'))
  from jsonb_array_elements(p_rows) r join item_answers a on a.item_id = (r ->> 'item_id')::uuid
  on conflict (item_id) do update set detector_score = excluded.detector_score, detector_correct = excluded.detector_correct, updated_at = now();
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- Crowd versus detector on the hardest 20% (lowest detector confidence). Verdict needs 50+ hard items.
create function crowd_vs_detector() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  perform require_admin();
  with scored as (
    select c.*, (a.correct_answer in ('ai', 'scam')) as truth
    from item_consensus c join item_answers a using (item_id)
    where c.detector_score is not null and c.weighted_ai_share is not null
  ),
  hard as (
    select * from scored order by abs(detector_score - 0.5) limit greatest(1, (select count(*) from scored) / 5)
  ),
  acc as (
    select count(*) n,
      avg(((detector_score >= 0.5) = truth)::int) detector,
      avg(((weighted_ai_share >= 0.5) = truth)::int) crowd,
      avg((((detector_score + weighted_ai_share) / 2 >= 0.5) = truth)::int) combined
    from hard
  )
  select jsonb_build_object('n', n, 'detector', round(detector, 3), 'crowd', round(crowd, 3), 'combined', round(combined, 3),
    'verdict', case when n < 50 then null
                    when combined > greatest(crowd, detector) + 0.02 then 'Combined beats both'
                    when crowd > detector + 0.02 then 'Crowd beats detector'
                    else 'No clear gain' end)
  into v from acc;
  return v;
end $$;

-- Dataset export: consensus already excludes opted-out and flagged players' votes.
create function dataset_export() returns table (
  item_id uuid, type item_type, correct_answer text, generator text,
  weighted_ai_share numeric, n_eff numeric, hard_case boolean, detector_score numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_admin();
  return query
    select i.id, i.type, a.correct_answer, i.provenance ->> 'generator', c.weighted_ai_share, c.n_eff, c.hard_case, c.detector_score
    from items i join item_answers a on a.item_id = i.id join item_consensus c on c.item_id = i.id
    order by i.created_at;
end $$;

-- Product health for /admin/stats. Every number says how it is computed in the UI.
create function admin_stats() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  perform require_admin();
  select jsonb_build_object(
    'players_per_day', (select coalesce(jsonb_agg(x order by x.day), '[]') from (
        select started_at::date as day, count(distinct player_id) as players from sessions
        where started_at > now() - interval '14 days' group by 1) x),
    'first_completion', (select jsonb_build_object('started', count(*), 'finished', count(*) filter (where finished_at is not null))
        from sessions where kind = 'first'),
    'next_day_return', (select jsonb_build_object('cohort', count(*), 'returned', count(*) filter (where exists (
          select 1 from sessions s2 where s2.player_id = f.player_id and s2.started_at::date = f.started_at::date + 1)))
        from sessions f where f.kind = 'first' and f.started_at < now() - interval '1 day'),
    'share_rate', (select jsonb_build_object('finished_dailies', count(*), 'shared', count(*) filter (where share_token is not null))
        from sessions where kind = 'daily' and finished_at is not null),
    'invites', (select jsonb_build_object(
        'links_made', (select count(*) from sessions where share_token is not null),
        'friend_rounds_started', (select count(*) from sessions where kind = 'friend'),
        'friend_rounds_finished', (select count(*) from sessions where kind = 'friend' and finished_at is not null))),
    'items', (select jsonb_build_object('live', count(*) filter (where status = 'live'), 'review', count(*) filter (where status = 'review'),
        'draft', count(*) filter (where status = 'draft'), 'retired', count(*) filter (where status = 'retired'),
        'burned', count(*) filter (where burned)) from items),
    'open_reports', (select count(*) from reports where status = 'open'),
    'flagged_players', (select count(*) from players where flagged),
    'alerts', (select coalesce(jsonb_agg(a order by a.created_at desc), '[]') from (
        select id, kind, item_id, message, created_at from admin_alerts where not resolved limit 20) a)
  ) into v;
  return v;
end $$;

revoke execute on function require_admin, set_detector_scores, crowd_vs_detector, dataset_export, admin_stats from anon, public;
grant execute on function set_detector_scores, crowd_vs_detector, dataset_export, admin_stats to authenticated;
