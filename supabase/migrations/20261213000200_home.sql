-- get_home: everything the /home hub needs in one call, for the signed-in player.
-- "Today" is the player's local date (players.tz). Counts come from data, never placeholders.
create function get_home() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_p players;
  v_today date;
  v_daily daily_sets;
  v_out jsonb;
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  select * into v_p from players where id = v_uid;
  v_today := (now() at time zone v_p.tz)::date;
  select * into v_daily from daily_sets where day = v_today;

  select jsonb_build_object(
    'handle', v_p.handle,
    'streak', v_p.streak,
    'freezes_left', v_p.freezes_left,
    'today', v_today,
    'daily', case when v_daily.id is null then null else (
      select jsonb_build_object('id', v_daily.id, 'number', v_daily.number,
        'photo', count(*) filter (where i.type = 'photo'),
        'voice', count(*) filter (where i.type = 'voice'),
        'text', count(*) filter (where i.type = 'text'))
      from daily_set_items d join items i on i.id = d.item_id where d.daily_id = v_daily.id) end,
    'today_session', (
      select jsonb_build_object('id', s.id, 'finished', s.finished_at is not null)
      from sessions s where s.player_id = v_uid and s.kind = 'daily' and s.daily_id = v_daily.id),
    'played_days', coalesce((
      select jsonb_agg(ds.day order by ds.day)
      from sessions s join daily_sets ds on ds.id = s.daily_id
      where s.player_id = v_uid and s.kind = 'daily' and s.finished_at is not null
        and ds.day between v_today - 6 and v_today), '[]'::jsonb),
    'group', (
      -- The player's largest group; rank among members who finished today's daily.
      select jsonb_build_object(
        'id', g.id, 'name', g.name,
        'played', (select count(*) from group_members m join sessions s on s.player_id = m.player_id
                   where m.group_id = g.id and s.daily_id = v_daily.id and s.kind = 'daily'
                     and s.finished_at is not null and m.player_id <> v_uid),
        'rank', (select r from (
                   select s.player_id, rank() over (order by s.score desc) r
                   from group_members m join sessions s on s.player_id = m.player_id
                   where m.group_id = g.id and s.daily_id = v_daily.id and s.kind = 'daily'
                     and s.finished_at is not null) x where x.player_id = v_uid))
      from groups g join group_members gm on gm.group_id = g.id and gm.player_id = v_uid
      order by (select count(*) from group_members m2 where m2.group_id = g.id) desc
      limit 1)
  ) into v_out;
  return v_out;
end $$;

revoke execute on function get_home from anon, public;
grant execute on function get_home to authenticated;
