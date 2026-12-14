-- Live group leaderboards. When a member finishes today's daily, the database pings each of
-- their groups on a PRIVATE realtime channel 'group:<id>'. The ping carries no scores: clients
-- refetch the board through get_leaderboard, which already checks membership.

create function notify_group_finish() returns trigger
language plpgsql security definer set search_path = public as $$
declare g uuid;
begin
  for g in select group_id from group_members where player_id = new.player_id loop
    perform realtime.send(jsonb_build_object('daily_id', new.daily_id), 'finished', 'group:' || g, true);
  end loop;
  return new;
end $$;
revoke execute on function notify_group_finish from anon, authenticated, public;

create trigger sessions_notify_group
  after update of finished_at on sessions
  for each row
  when (new.kind = 'daily' and old.finished_at is null and new.finished_at is not null)
  execute function notify_group_finish();

-- Only members may listen on a group's channel.
create policy group_members_receive on realtime.messages for select to authenticated
  using (
    realtime.topic() ~ '^group:[0-9a-f-]{36}$'
    and public.is_group_member(substring(realtime.topic() from 7)::uuid)
  );
