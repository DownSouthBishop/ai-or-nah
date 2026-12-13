-- Stage 7: own analytics. Events are written by players (insert-own policy, stage 1)
-- and read only by admins. No third-party trackers, no personal data in props.
create policy admin_read on events for select to authenticated using (has_role(auth.uid(), 'admin'));
create index events_name_idx on events (name, created_at);

-- Funnels from the spec, all from the events table.
create function admin_funnels() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  perform require_admin();
  select jsonb_build_object(
    'first_session', jsonb_build_object(
      'started', (select count(distinct player_id) from events where name = 'first_session_start'),
      'completed', (select count(distinct player_id) from events where name = 'first_session_complete')),
    'daily_to_share', jsonb_build_object(
      'completed', (select count(*) from events where name = 'daily_complete'),
      'shared', (select count(*) from events where name = 'share_sent')),
    'link_to_round', jsonb_build_object(
      'opened', (select count(*) from events where name = 'share_link_open'),
      'finished', (select count(*) from events where name = 'friend_round_complete')),
    'day1_return', jsonb_build_object(
      'cohort', (select count(distinct player_id) from events where name = 'app_open' and created_at < now() - interval '1 day'),
      'returned', (select count(distinct e.player_id) from events e where e.name = 'app_open' and exists (
         select 1 from events e2 where e2.player_id = e.player_id and e2.name = 'app_open'
           and e2.created_at::date = e.created_at::date + 1)))
  ) into v;
  return v;
end $$;
revoke execute on function admin_funnels from anon, public;
grant execute on function admin_funnels to authenticated;
