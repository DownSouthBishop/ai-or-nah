-- Admin controls for the daily calendar.
alter table daily_sets add column locked boolean not null default false;

-- Rebuild: drop unlocked future sets (not yet played) and build again.
create function admin_rebuild_daily(p_days int default 14) returns int
language plpgsql security definer set search_path = public as $$
begin
  perform require_admin();
  delete from daily_sets d where d.day > current_date and not d.locked
    and not exists (select 1 from sessions s where s.daily_id = d.id);
  return build_daily(p_days);
end $$;

-- Swap one position in an unlocked set for another live item.
create function admin_swap_daily_item(p_daily_id uuid, p_position smallint, p_item_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform require_admin();
  if (select locked from daily_sets where id = p_daily_id) then raise exception 'day is locked'; end if;
  if not exists (select 1 from items where id = p_item_id and status = 'live') then raise exception 'item is not live'; end if;
  update daily_set_items set item_id = p_item_id where daily_id = p_daily_id and position = p_position;
end $$;

-- Is the signed-in user an admin? (The console's gate; every write is still checked by RLS.)
create function am_admin() returns boolean language sql stable security definer set search_path = public as $$
  select has_role(auth.uid(), 'admin')
$$;

revoke execute on function admin_rebuild_daily, admin_swap_daily_item, am_admin from anon, public;
grant execute on function admin_rebuild_daily, admin_swap_daily_item, am_admin to authenticated;
