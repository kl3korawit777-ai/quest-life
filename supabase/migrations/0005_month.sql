-- 0005_month.sql  (Phase 4)
-- docs/backend.md §5.6 get_month — SECURITY INVOKER, อ่านอย่างเดียว (ไม่แก้ข้อมูล)
-- index ที่ใช้: tasks(user_id, due_date), quest_logs(user_id, log_date), quest_completions(user_id, completed_on),
-- ledger(user_id, effective_date) มีครบแล้วจาก 0002/0003 จึงไม่เพิ่ม

create or replace function public.get_month(p_year int, p_month int)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_first date;
  v_last  date;
  v_today date;
  v_out   jsonb;
begin
  if v_uid is null then
    raise exception using errcode = 'P0001', message = 'unauthenticated';
  end if;
  if p_year is null or p_month is null or p_year < 1900 or p_year > 2999 or p_month < 1 or p_month > 12 then
    raise exception using errcode = 'P0001', message = 'invalid_input';
  end if;
  v_first := make_date(p_year, p_month, 1);
  v_last := (v_first + interval '1 month' - interval '1 day')::date;
  v_today := public.period_day(v_uid, now());

  select coalesce(jsonb_agg(jsonb_build_object(
      'date', g.d,
      -- เควส daily/days ที่ถึงรอบวันนั้น (รวม active = false และที่ archive แล้วโดยอาศัย end_date)
      'quests_total', (
        select count(*)::int from public.quests q
        where q.user_id = v_uid and q.schedule ->> 'kind' in ('daily', 'days')
          and public.is_due_on(q.schedule, q.start_date, q.end_date, g.d)),
      -- completion ที่ completed_on = วันนั้น (รวม weekly)
      'quests_completed', (
        select count(*)::int from public.quest_completions c
        where c.user_id = v_uid and c.completed_on = g.d),
      'minutes_logged', (
        select coalesce(sum(l.value), 0)::int
        from public.quest_logs l
        join public.quests q on q.user_id = l.user_id and q.id = l.quest_id
        where l.user_id = v_uid and l.log_date = g.d and q.goal_type = 'minutes'),
      'coins_earned', (
        select coalesce(sum(l.coins_delta), 0)::int from public.ledger l
        where l.user_id = v_uid and l.effective_date = g.d and l.reason <> 'reward'),
      'items', coalesce((
        select jsonb_agg(i.j order by i.ord, i.sub, i.title)
        from (
          select 0 as ord, coalesce(t.due_time::text, '99') as sub, t.title,
                 jsonb_build_object('title', t.title, 'color', coalesce(c.color, '#3F5965'),
                                    'kind', 'task', 'done', t.completed_at is not null) as j
          from public.tasks t
          left join public.categories c on c.user_id = t.user_id and c.id = t.category_id
          where t.user_id = v_uid and t.due_date = g.d
          union all
          -- เควส daily/days ที่ถึงรอบ: เฉพาะวันนี้และวันที่ผ่านมาแล้ว
          select 1, lpad(q.sort_order::text, 8, '0'), q.title,
                 jsonb_build_object('title', q.title, 'color', coalesce(c.color, '#3F5965'), 'kind', 'quest',
                   'done', exists (select 1 from public.quest_completions qc
                                   where qc.user_id = v_uid and qc.quest_id = q.id
                                     and qc.period_key = public.period_key_pure(g.d, q.schedule ->> 'kind')))
          from public.quests q
          left join public.categories c on c.user_id = q.user_id and c.id = q.category_id
          where q.user_id = v_uid and g.d <= v_today and q.schedule ->> 'kind' in ('daily', 'days')
            and public.is_due_on(q.schedule, q.start_date, q.end_date, g.d)
          union all
          -- weekly: แสดงเฉพาะวันที่ข้ามเส้นสำเร็จ
          select 1, lpad(q.sort_order::text, 8, '0'), q.title,
                 jsonb_build_object('title', q.title, 'color', coalesce(c.color, '#3F5965'), 'kind', 'quest', 'done', true)
          from public.quests q
          join public.quest_completions qc on qc.user_id = q.user_id and qc.quest_id = q.id and qc.completed_on = g.d
          left join public.categories c on c.user_id = q.user_id and c.id = q.category_id
          where q.user_id = v_uid and q.schedule ->> 'kind' = 'times_per_week'
        ) i), '[]'::jsonb)
    ) order by g.d), '[]'::jsonb)
  into v_out
  from generate_series(v_first, v_last, interval '1 day') as gs(ts)
  cross join lateral (select gs.ts::date as d) g;

  return v_out;
end;
$$;
revoke all on function public.get_month(int, int) from public, anon;
grant execute on function public.get_month(int, int) to authenticated;
