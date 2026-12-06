-- 0006_stats.sql  (Phase 5)
-- docs/backend.md §5.6 get_stats — SECURITY INVOKER, อ่านอย่างเดียว
-- "วันนี้" = period_day(user, p_at); ชั่วโมงนับเฉพาะเควสแบบ minutes; perfect day ไม่นับ times_per_week

create or replace function public.get_stats(p_range text, p_at timestamptz default now())
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_uid     uuid := auth.uid();
  v_today   date;
  v_from    date;
  v_pfrom   date;
  v_pto     date;
  v_hm_from date;
  v_hours   numeric;
  v_prev    numeric;
  v_buckets jsonb;
  v_days    jsonb;
  v_totals  jsonb;
  v_cats    jsonb;
  v_heat    jsonb;
  v_top     jsonb;
  v_done    int;
  v_coins   int;
  v_perfect int;
  v_pct     int;
begin
  if v_uid is null then
    raise exception using errcode = 'P0001', message = 'unauthenticated';
  end if;
  if p_range is null or p_range not in ('last7', 'last30', 'year') then
    raise exception using errcode = 'P0001', message = 'invalid_input';
  end if;

  v_today := public.period_day(v_uid, p_at);
  v_hm_from := v_today - 139;
  if p_range = 'last7' then
    v_from := v_today - 6;  v_pfrom := v_today - 13; v_pto := v_today - 7;
  elsif p_range = 'last30' then
    v_from := v_today - 29; v_pfrom := v_today - 59; v_pto := v_today - 30;
  else
    v_from := make_date(extract(year from v_today)::int, 1, 1);
    v_pfrom := (v_from - interval '1 year')::date;
    v_pto := (v_today - interval '1 year')::date;
  end if;

  -- ชั่วโมงรวมช่วงนี้ / ช่วงก่อน
  select coalesce(sum(l.value), 0) / 60.0 into v_hours
  from public.quest_logs l join public.quests q on q.user_id = l.user_id and q.id = l.quest_id
  where l.user_id = v_uid and q.goal_type = 'minutes' and l.log_date between v_from and v_today;
  select coalesce(sum(l.value), 0) / 60.0 into v_prev
  from public.quest_logs l join public.quests q on q.user_id = l.user_id and q.id = l.quest_id
  where l.user_id = v_uid and q.goal_type = 'minutes' and l.log_date between v_pfrom and v_pto;
  v_pct := case when v_prev = 0 then null else round((v_hours - v_prev) / v_prev * 100)::int end;

  -- bucket
  if p_range = 'year' then
    select jsonb_agg(jsonb_build_object(
      'label', extract(month from m.s)::int::text, 'date_from', m.s::date,
      'date_to', (m.s + interval '1 month' - interval '1 day')::date,
      'hours', round(coalesce((
        select sum(l.value) from public.quest_logs l
        join public.quests q on q.user_id = l.user_id and q.id = l.quest_id
        where l.user_id = v_uid and q.goal_type = 'minutes'
          and l.log_date between m.s::date and (m.s + interval '1 month' - interval '1 day')::date), 0) / 60.0, 2)
    ) order by m.s) into v_buckets
    from generate_series(v_from::timestamp, v_from::timestamp + interval '11 months', interval '1 month') m(s);
  else
    select jsonb_agg(jsonb_build_object(
      'label', extract(day from g.d)::int::text, 'date_from', g.d, 'date_to', g.d,
      'hours', round(coalesce((
        select sum(l.value) from public.quest_logs l
        join public.quests q on q.user_id = l.user_id and q.id = l.quest_id
        where l.user_id = v_uid and q.goal_type = 'minutes' and l.log_date = g.d), 0) / 60.0, 2)
    ) order by g.d) into v_buckets
    from (select x::date as d from generate_series(v_from, v_today, interval '1 day') x) g;
  end if;

  select count(*)::int into v_done from public.quest_completions c
  where c.user_id = v_uid and c.completed_on between v_from and v_today;
  v_done := v_done + (select count(*)::int from public.tasks t
    where t.user_id = v_uid and t.completed_at is not null
      and public.period_day(v_uid, t.completed_at) between v_from and v_today);

  select coalesce(sum(l.coins_delta), 0)::int into v_coins from public.ledger l
  where l.user_id = v_uid and l.reason <> 'reward' and l.effective_date between v_from and v_today;

  -- รายวัน (ใช้ทั้ง perfect day และ heatmap)
  select jsonb_agg(to_jsonb(r) order by r.d) into v_days from (
  select g.d,
    (select count(*)::int from public.quests q
      where q.user_id = v_uid and q.schedule ->> 'kind' in ('daily', 'days')
        and public.is_due_on(q.schedule, q.start_date, q.end_date, g.d)) as total,
    (select count(distinct c.quest_id)::int from public.quest_completions c
      join public.quests q on q.user_id = c.user_id and q.id = c.quest_id
      where c.user_id = v_uid and c.completed_on = g.d and q.schedule ->> 'kind' in ('daily', 'days')
        and public.is_due_on(q.schedule, q.start_date, q.end_date, g.d)) as done,
    (exists (select 1 from public.quest_logs l where l.user_id = v_uid and l.log_date = g.d)
      or exists (select 1 from public.quest_completions c where c.user_id = v_uid and c.completed_on = g.d)
      or exists (select 1 from public.tasks t where t.user_id = v_uid and t.completed_at is not null
                 and public.period_day(v_uid, t.completed_at) = g.d)) as active
  from (select x::date as d from generate_series(least(v_from, v_hm_from), v_today, interval '1 day') x) g) r;

  select count(*)::int into v_perfect
  from jsonb_to_recordset(v_days) as s(d date, total int, done int, active boolean)
  where d between v_from and v_today and total > 0 and done = total;

  select jsonb_agg(jsonb_build_object('date', d, 'level',
      case when not active then 0
           when total > 0 and done = total then 4
           when total = 0 then 1
           when done::numeric / total >= 0.75 then 3
           when done::numeric / total >= 0.5 then 2
           else 1 end) order by d) into v_heat
  from jsonb_to_recordset(v_days) as s(d date, total int, done int, active boolean) where d >= v_hm_from;

  select coalesce(jsonb_agg(jsonb_build_object('name', x.name, 'color', x.color, 'hours', round(x.h / 60.0, 2))
                            order by x.h desc, x.name), '[]'::jsonb) into v_cats
  from (select coalesce(c.name, 'ไม่มีหมวด') as name, coalesce(c.color, '#3F5965') as color, sum(l.value) as h
        from public.quest_logs l
        join public.quests q on q.user_id = l.user_id and q.id = l.quest_id
        left join public.categories c on c.user_id = q.user_id and c.id = q.category_id
        where l.user_id = v_uid and q.goal_type = 'minutes' and l.log_date between v_from and v_today
        group by c.id, c.name, c.color having sum(l.value) > 0) x;

  select coalesce(jsonb_agg(jsonb_build_object('name', t.title, 'color', t.color, 'completions', t.n,
                   'hours', round(t.mins / 60.0, 2), 'coins', t.coins) order by t.n desc, t.mins desc, t.coins desc, t.title), '[]'::jsonb)
  into v_top
  from (select * from (
          select q.title, coalesce(c.color, '#3F5965') as color,
            (select count(*)::int from public.quest_completions qc
              where qc.user_id = v_uid and qc.quest_id = q.id and qc.completed_on between v_from and v_today) as n,
            case when q.goal_type = 'minutes' then coalesce((select sum(l.value) from public.quest_logs l
              where l.user_id = v_uid and l.quest_id = q.id and l.log_date between v_from and v_today), 0) else 0 end as mins,
            coalesce((select sum(l.coins_delta) from public.ledger l
              where l.user_id = v_uid and l.ref_type = 'quest' and l.ref_id = q.id
                and l.effective_date between v_from and v_today), 0)::int as coins
          from public.quests q
          left join public.categories c on c.user_id = q.user_id and c.id = q.category_id
          where q.user_id = v_uid) z
        where z.n > 0 or z.mins > 0
        order by z.n desc, z.mins desc, z.coins desc, z.title limit 5) t;

  v_totals := jsonb_build_object('hours', round(v_hours, 2), 'completions', v_done,
                                 'coins_earned', v_coins, 'perfect_days', v_perfect);
  return jsonb_build_object(
    'range', p_range, 'date_from', v_from, 'date_to', v_today,
    'buckets', v_buckets, 'totals', v_totals, 'prev_change_pct', v_pct,
    'hours_by_category', v_cats, 'heatmap', v_heat, 'top_quests', v_top);
end;
$$;
revoke all on function public.get_stats(text, timestamptz) from public, anon;
grant execute on function public.get_stats(text, timestamptz) to authenticated;
