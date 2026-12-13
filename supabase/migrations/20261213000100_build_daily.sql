-- build_daily: builds daily sets for the next p_days days (spec, Prompt 1 rules).
-- 10 live items: 4 photo, 3 voice, 3 text; difficulty rises with position;
-- at least 2 gold; nothing used in the last 60 days; position 10 is the item that
-- fooled the most players over the previous 7 days (votes >= 30), else the hardest unused.
-- Days without enough eligible items are skipped with a notice (the app then offers practice).

create function build_daily(p_days int default 3) returns int
language plpgsql security definer set search_path = public as $$
declare
  v_day date;
  v_built int := 0;
  v_daily uuid;
  v_hard record;
  v_need jsonb;
  v_picked uuid[];
  v_gold_count int;
begin
  for i in 0 .. p_days - 1 loop
    v_day := current_date + i;
    continue when exists (select 1 from daily_sets where day = v_day);

    -- Position 10: yesterday-ish hardest, allowed to repeat (it is the "come back for it" item).
    select it.id, it.type into v_hard
    from items it
    join item_stats st on st.item_id = it.id
    where it.status = 'live' and st.votes >= 30
      and exists (select 1 from daily_set_items dsi join daily_sets ds on ds.id = dsi.daily_id
                  where dsi.item_id = it.id and ds.day between v_day - 7 and v_day - 1)
    order by st.fooled_pct desc
    limit 1;

    if v_hard.id is null then
      select it.id, it.type into v_hard
      from items it
      where it.status = 'live'
        and not exists (select 1 from daily_set_items dsi join daily_sets ds on ds.id = dsi.daily_id
                        where dsi.item_id = it.id and ds.day > v_day - 60)
      order by it.difficulty desc, random()
      limit 1;
    end if;

    if v_hard.id is null then
      raise notice 'build_daily: no items for %', v_day;
      continue;
    end if;

    v_need := jsonb_build_object('photo', 4, 'voice', 3, 'text', 3);
    v_need := jsonb_set(v_need, array[v_hard.type::text], to_jsonb((v_need ->> v_hard.type::text)::int - 1));

    -- Pick the other 9: per type, gold first (randomly) so at least 2 gold land when available.
    with eligible as (
      select it.id, it.type, it.difficulty, it.is_gold,
             row_number() over (partition by it.type order by it.is_gold desc, random()) as rn
      from items it
      where it.status = 'live' and it.id <> v_hard.id
        and not exists (select 1 from daily_set_items dsi join daily_sets ds on ds.id = dsi.daily_id
                        where dsi.item_id = it.id and ds.day > v_day - 60)
    )
    select array_agg(id order by difficulty, random()), count(*) filter (where is_gold)
    into v_picked, v_gold_count
    from eligible
    where rn <= (v_need ->> type::text)::int;

    if coalesce(array_length(v_picked, 1), 0) < 9 then
      raise notice 'build_daily: not enough eligible items for %', v_day;
      continue;
    end if;
    if v_gold_count < 2 then
      raise notice 'build_daily: only % gold items on %', v_gold_count, v_day;
    end if;

    insert into daily_sets (day, number)
    values (v_day, coalesce((select max(number) from daily_sets), 0) + 1)
    returning id into v_daily;

    insert into daily_set_items (daily_id, position, item_id)
    select v_daily, ord, item_id from unnest(v_picked) with ordinality as t(item_id, ord);
    insert into daily_set_items (daily_id, position, item_id) values (v_daily, 10, v_hard.id);

    v_built := v_built + 1;
  end loop;
  return v_built;
end $$;

revoke execute on function build_daily from anon, authenticated, public;

create extension if not exists pg_cron;
select cron.schedule('build-daily', '15 0 * * *', $$select public.build_daily(3)$$);
