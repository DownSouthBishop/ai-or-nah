-- get_groups: the player's groups, each with its rank among all groups for a daily.
-- Group rank = average score of members who finished that daily; only groups with >= 2 players count.
create function get_groups(p_daily_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  with mine as (
    select g.id, g.name, g.code from groups g
    join group_members m on m.group_id = g.id and m.player_id = auth.uid()
  ),
  scores as (
    select m.group_id, avg(s.score) avg_score
    from group_members m
    join sessions s on s.player_id = m.player_id and s.daily_id = p_daily_id
      and s.kind = 'daily' and s.finished_at is not null
    group by m.group_id
    having count(*) >= 2
  ),
  ranked as (select group_id, rank() over (order by avg_score desc) r, count(*) over () total from scores)
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', mine.id, 'name', mine.name, 'code', mine.code, 'rank', ranked.r, 'of', ranked.total
  ) order by mine.name), '[]'::jsonb)
  from mine left join ranked on ranked.group_id = mine.id
$$;

-- The built-in "Friends" board: you, everyone who played a round you shared,
-- and everyone whose shared round you played. Handles and scores only.
create function get_friends_board(p_daily_id uuid)
returns table (rank bigint, handle text, score smallint, is_me boolean)
language sql stable security definer set search_path = public as $$
  with my_sessions as (select id from sessions where player_id = auth.uid()),
  friends as (
    select s.player_id from sessions s where s.source_session_id in (select id from my_sessions)
    union
    select src.player_id from sessions s join sessions src on src.id = s.source_session_id where s.player_id = auth.uid()
    union
    select auth.uid()
  ),
  best as (
    select s.player_id, max(s.score) as score, min(s.finished_at) as fin
    from sessions s
    where s.player_id in (select player_id from friends) and s.daily_id = p_daily_id
      and s.kind in ('daily', 'friend') and s.finished_at is not null
    group by s.player_id
  )
  select rank() over (order by b.score desc, b.fin), p.handle, b.score, p.id = auth.uid()
  from best b join players p on p.id = b.player_id
$$;

revoke execute on function get_groups, get_friends_board from anon, public;
grant execute on function get_groups, get_friends_board to authenticated;
