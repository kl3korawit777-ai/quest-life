-- 0008_goals.sql  (Phase 8)
-- docs/backend.md §2.1 goals, §2.2, §5.5 complete_goal / uncomplete_goal, §5.6 check_ledger v4, get_coin_history (label ของ goal)

create table public.goals (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 120),
  horizon     text not null check (horizon in ('short', 'mid', 'long')),
  due_date    date,
  bonus_coins int  not null default 0 check (bonus_coins between 0 and 10000),
  done_at     timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint goals_user_id_id_key unique (user_id, id)
);
create index goals_user_horizon_idx on public.goals (user_id, horizon);

create trigger goals_touch_updated_at before update on public.goals
  for each row execute function app_private.touch_updated_at();

alter table public.goals enable row level security;
alter table public.goals force row level security;
revoke all on public.goals from public, anon, authenticated;
grant select, delete on public.goals to authenticated;
grant insert (title, horizon, due_date, bonus_coins) on public.goals to authenticated;
grant update (title, horizon, due_date, bonus_coins) on public.goals to authenticated;

create policy goals_select on public.goals for select to authenticated using (user_id = (select auth.uid()));
create policy goals_insert on public.goals for insert to authenticated with check (user_id = (select auth.uid()));
create policy goals_update on public.goals for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy goals_delete on public.goals for delete to authenticated using (user_id = (select auth.uid()));

-- ===========================================================================
-- complete_goal / uncomplete_goal (_at = ฉีดเวลาให้ test)
-- ===========================================================================
create or replace function app_private.complete_goal_at(p_uid uuid, p_goal_id uuid, p_request_id uuid, p_at timestamptz)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_args   jsonb := jsonb_build_object('p_goal_id', p_goal_id);
  v_replay jsonb;
  g        public.goals%rowtype;
  v_id     uuid;
  v_delta  int;
  v_result jsonb;
begin
  v_replay := app_private.begin_request(p_uid, p_request_id, 'complete_goal', v_args);
  if v_replay is not null then return v_replay || '{"replayed":true}'::jsonb; end if;

  select * into g from public.goals where id = p_goal_id and user_id = p_uid for update;
  if not found then perform app_private.raise_error('not_found'); end if;
  if g.done_at is not null then perform app_private.raise_error('already_completed'); end if;

  update public.goals set done_at = p_at where id = g.id;
  -- bonus 0 → award คืน null ไม่สร้างแถว ledger
  v_id := app_private.award(p_uid, g.bonus_coins, 'goal', 'goal', g.id, null, public.period_day(p_uid, p_at), p_request_id, p_at);
  v_delta := case when v_id is null then 0 else g.bonus_coins end;

  v_result := jsonb_build_object(
    'ok', true, 'replayed', false, 'goal_id', g.id, 'done_at', p_at,
    'coins_delta', v_delta, 'balance', app_private.balance(p_uid));
  perform app_private.finish_request(p_uid, p_request_id, 'complete_goal', v_args, v_result);
  return v_result;
end;
$$;

create or replace function app_private.uncomplete_goal_at(p_uid uuid, p_goal_id uuid, p_request_id uuid, p_at timestamptz)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_args   jsonb := jsonb_build_object('p_goal_id', p_goal_id);
  v_replay jsonb;
  g        public.goals%rowtype;
  v_delta  int := 0;
  v_result jsonb;
begin
  v_replay := app_private.begin_request(p_uid, p_request_id, 'uncomplete_goal', v_args);
  if v_replay is not null then return v_replay || '{"replayed":true}'::jsonb; end if;

  select * into g from public.goals where id = p_goal_id and user_id = p_uid for update;
  if not found then perform app_private.raise_error('not_found'); end if;
  if g.done_at is null then perform app_private.raise_error('not_completed'); end if;

  update public.goals set done_at = null where id = g.id;
  if app_private.refund_on_untick(p_uid) then
    v_delta := app_private.reverse_latest(p_uid, 'goal', g.id, null, p_request_id, p_at);
  end if;

  v_result := jsonb_build_object(
    'ok', true, 'replayed', false, 'goal_id', g.id,
    'coins_delta', v_delta, 'balance', app_private.balance(p_uid));
  perform app_private.finish_request(p_uid, p_request_id, 'uncomplete_goal', v_args, v_result);
  return v_result;
end;
$$;

revoke all on function app_private.complete_goal_at(uuid, uuid, uuid, timestamptz) from public, anon, authenticated;
revoke all on function app_private.uncomplete_goal_at(uuid, uuid, uuid, timestamptz) from public, anon, authenticated;

create or replace function public.complete_goal(p_goal_id uuid, p_request_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  return app_private.complete_goal_at(auth.uid(), p_goal_id, p_request_id, now());
end;
$$;

create or replace function public.uncomplete_goal(p_goal_id uuid, p_request_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  return app_private.uncomplete_goal_at(auth.uid(), p_goal_id, p_request_id, now());
end;
$$;

revoke all on function public.complete_goal(uuid, uuid) from public, anon;
revoke all on function public.uncomplete_goal(uuid, uuid) from public, anon;
grant execute on function public.complete_goal(uuid, uuid) to authenticated;
grant execute on function public.uncomplete_goal(uuid, uuid) to authenticated;

-- ===========================================================================
-- get_coin_history: label ของ goal = ชื่อเป้าหมาย
-- ===========================================================================
create or replace function public.get_coin_history(p_limit int default 30, p_before timestamptz default null)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_uid    uuid := auth.uid();
  v_earned int;
  v_spent  int;
  v_items  jsonb;
begin
  if v_uid is null then
    raise exception using errcode = 'P0001', message = 'unauthenticated';
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 100 then
    raise exception using errcode = 'P0001', message = 'invalid_input';
  end if;

  select coalesce(sum(l.coins_delta) filter (where l.reason <> 'reward'), 0)::int,
         coalesce(sum(-l.coins_delta) filter (where l.reason = 'reward'), 0)::int
  into v_earned, v_spent
  from public.ledger l where l.user_id = v_uid;

  select coalesce(jsonb_agg(jsonb_build_object(
      'id', x.id, 'coins_delta', x.coins_delta, 'reason', x.reason, 'label', x.label,
      'effective_date', x.effective_date, 'created_at', x.created_at
    ) order by x.created_at desc, x.id desc), '[]'::jsonb)
  into v_items
  from (
    select l.id, l.coins_delta, l.reason, l.effective_date, l.created_at,
      case l.reason
        when 'task'   then coalesce(t.title, 'งานที่ลบแล้ว') || case when l.reverses_id is not null then ' (ยกเลิก)' else '' end
        when 'quest'  then coalesce(q.title, 'เควส') || case when l.reverses_id is not null then ' ยกเลิก' else ' ครบ' end
        when 'reward' then 'แลก' || coalesce(rd.reward_title, 'รางวัล')
        when 'goal'   then coalesce(g.title, 'เป้าหมายที่ลบแล้ว') || case when l.reverses_id is not null then ' (ยกเลิก)' else '' end
        else 'ปรับยอด'
      end as label
    from public.ledger l
    left join public.tasks t on l.reason = 'task' and t.user_id = l.user_id and t.id = l.ref_id
    left join public.quests q on l.reason = 'quest' and q.user_id = l.user_id and q.id = l.ref_id
    left join public.goals g on l.reason = 'goal' and g.user_id = l.user_id and g.id = l.ref_id
    left join public.redemptions rd on l.reason = 'reward' and rd.user_id = l.user_id and rd.id = l.ref_id
    where l.user_id = v_uid and (p_before is null or l.created_at < p_before)
    order by l.created_at desc, l.id desc
    limit p_limit
  ) x;

  return jsonb_build_object('earned_total', v_earned, 'spent_total', v_spent, 'items', v_items);
end;
$$;
revoke all on function public.get_coin_history(int, timestamptz) from public, anon;
grant execute on function public.get_coin_history(int, timestamptz) to authenticated;

-- ===========================================================================
-- check_ledger v4: C5 รวม goal; C8 ไม่ถือว่า goal เป็น ref ที่ยังไม่มีตาราง
-- ===========================================================================
create or replace function public.check_ledger()
returns table (check_name text, violations bigint, sample jsonb)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_uid    uuid := auth.uid();
  v_refund boolean;
  v_today  date;
begin
  if v_uid is null then
    raise exception using errcode = 'P0001', message = 'unauthenticated';
  end if;
  v_refund := coalesce((select (p.settings->>'refund_on_untick')::boolean from public.profiles p where p.user_id = v_uid), true);
  v_today := public.period_day(v_uid, now());

  -- C1: completion ⇔ award ค้างพอดี 1 (refund=true) / ≥ 1 (refund=false); โควตา coins = 0 ไม่มี award ได้
  return query
  with aw as (
    select l.ref_id, l.ref_key, count(*) as cnt
    from public.ledger l
    where l.user_id = v_uid and l.ref_type = 'quest' and l.coins_delta > 0 and l.reverses_id is null
      and not exists (select 1 from public.ledger r where r.reverses_id = l.id and r.user_id = v_uid)
    group by l.ref_id, l.ref_key
  ), bad as (
    select c.quest_id, c.period_key, coalesce(a.cnt, 0) as outstanding
    from public.quest_completions c
    join public.quests q on q.user_id = c.user_id and q.id = c.quest_id
    left join aw a on a.ref_id = c.quest_id and a.ref_key = c.period_key
    where c.user_id = v_uid
      and ((v_refund and coalesce(a.cnt, 0) <> 1) or (not v_refund and coalesce(a.cnt, 0) < 1))
      and not (q.coins = 0 and coalesce(a.cnt, 0) = 0)
    union all
    select a.ref_id, a.ref_key, a.cnt
    from aw a
    where v_refund
      and not exists (select 1 from public.quest_completions c
                      where c.user_id = v_uid and c.quest_id = a.ref_id and c.period_key = a.ref_key)
  )
  select 'completion_without_award'::text, (select count(*) from bad),
         coalesce((select jsonb_agg(to_jsonb(s)) from (select * from bad limit 5) s), '[]'::jsonb);

  -- C2: ref ใดมีแถวบวกที่ยังไม่ถูก reverse > 1
  return query
  with bad as (
    select o.ref_type, o.ref_id, o.ref_key, count(*) as n
    from public.ledger o
    where o.user_id = v_uid and o.coins_delta > 0 and o.reverses_id is null and o.ref_id is not null
      and not exists (select 1 from public.ledger r where r.reverses_id = o.id and r.user_id = v_uid)
    group by o.ref_type, o.ref_id, o.ref_key
    having count(*) > 1
  )
  select 'double_award'::text, (select count(*) from bad),
         coalesce((select jsonb_agg(to_jsonb(s)) from (select * from bad limit 5) s), '[]'::jsonb);

  -- C3: reversal ไม่ตรงข้ามแถวเดิม
  return query
  with bad as (
    select r.id, r.reverses_id
    from public.ledger r
    join public.ledger o on o.id = r.reverses_id and o.user_id = r.user_id
    where r.user_id = v_uid and r.reverses_id is not null
      and (r.coins_delta <> -o.coins_delta or r.reason <> o.reason
           or r.ref_type is distinct from o.ref_type or r.ref_id is distinct from o.ref_id
           or r.ref_key is distinct from o.ref_key or r.effective_date <> o.effective_date
           or o.coins_delta <= 0)
  )
  select 'bad_reversal'::text, (select count(*) from bad),
         coalesce((select jsonb_agg(to_jsonb(s)) from (select * from bad limit 5) s), '[]'::jsonb);

  -- C4: reversal ของ reversal
  return query
  with bad as (
    select r.id, r.reverses_id
    from public.ledger r
    join public.ledger o on o.id = r.reverses_id and o.user_id = r.user_id
    where r.user_id = v_uid and o.reverses_id is not null
  )
  select 'reversal_of_reversal'::text, (select count(*) from bad),
         coalesce((select jsonb_agg(to_jsonb(s)) from (select * from bad limit 5) s), '[]'::jsonb);

  -- C5: สถานะ task / goal กับ award ค้าง (ตัวที่ถูกลบข้าม)
  return query
  with bad as (
    select t.id, t.title, (t.completed_at is not null) as done, n.cnt as outstanding_awards
    from public.tasks t
    cross join lateral (
      select count(*) as cnt from public.ledger l
      where l.user_id = v_uid and l.ref_type = 'task' and l.ref_id = t.id
        and l.coins_delta > 0 and l.reverses_id is null
        and not exists (select 1 from public.ledger r where r.reverses_id = l.id and r.user_id = v_uid)
    ) n
    where t.user_id = v_uid and (
      (v_refund and (
         (t.completed_at is not null and n.cnt <> 1 and not (t.coins = 0 and n.cnt = 0))
         or (t.completed_at is null and n.cnt <> 0)))
      or (not v_refund and t.completed_at is not null and n.cnt < 1 and t.coins > 0)
    )
    union all
    select g.id, g.title, (g.done_at is not null) as done, n.cnt as outstanding_awards
    from public.goals g
    cross join lateral (
      select count(*) as cnt from public.ledger l
      where l.user_id = v_uid and l.ref_type = 'goal' and l.ref_id = g.id
        and l.coins_delta > 0 and l.reverses_id is null
        and not exists (select 1 from public.ledger r where r.reverses_id = l.id and r.user_id = v_uid)
    ) n
    where g.user_id = v_uid and (
      (v_refund and (
         (g.done_at is not null and n.cnt <> 1 and not (g.bonus_coins = 0 and n.cnt = 0))
         or (g.done_at is null and n.cnt <> 0)))
      or (not v_refund and g.done_at is not null and n.cnt < 1 and g.bonus_coins > 0)
    )
  )
  select 'task_goal_state'::text, (select count(*) from bad),
         coalesce((select jsonb_agg(to_jsonb(s)) from (select * from bad limit 5) s), '[]'::jsonb);

  -- C6: 60 วันล่าสุด คำนวณ met ใหม่จาก logs เทียบกับการมี completion
  return query
  with cand as (
    select x.quest_id, x.key, min(x.d) as d from (
      select l.quest_id, public.period_key_pure(l.log_date, q.schedule ->> 'kind') as key, l.log_date as d
      from public.quest_logs l
      join public.quests q on q.user_id = l.user_id and q.id = l.quest_id
      where l.user_id = v_uid and l.log_date >= v_today - 60
      union all
      select c.quest_id, c.period_key, c.completed_on
      from public.quest_completions c
      where c.user_id = v_uid and c.completed_on >= v_today - 60
    ) x group by x.quest_id, x.key
  ), calc as (
    select cd.quest_id, cd.key, cd.d,
      case when q.schedule ->> 'kind' = 'times_per_week' then
        (select count(*) from (
           select 1 from public.quest_logs l, public.period_bounds(cd.d, 'times_per_week') b
           where l.user_id = v_uid and l.quest_id = q.id
             and l.log_date between b.period_start and b.period_end
           group by l.log_date having sum(l.value) >= q.goal_value) s) >= (q.schedule ->> 'n')::int
      else
        public.is_due_on(q.schedule, q.start_date, q.end_date, cd.d)
        and coalesce((select sum(l.value) from public.quest_logs l
                      where l.user_id = v_uid and l.quest_id = q.id and l.log_date = cd.d), 0) >= q.goal_value
      end as met,
      exists (select 1 from public.quest_completions c
              where c.user_id = v_uid and c.quest_id = cd.quest_id and c.period_key = cd.key) as has
    from cand cd
    join public.quests q on q.user_id = v_uid and q.id = cd.quest_id
  ), bad as (
    select quest_id, key as period_key, met, has from calc where met <> has
  )
  select 'completion_state_mismatch'::text, (select count(*) from bad),
         coalesce((select jsonb_agg(to_jsonb(s)) from (select * from bad limit 5) s), '[]'::jsonb);

  -- C7: redemption ทุกแถวมี ledger −cost ตรงกัน และ ledger reason reward ทุกแถวมี redemption
  return query
  with bad as (
    select rd.id as redemption_id, rd.ledger_id, rd.cost
    from public.redemptions rd
    where rd.user_id = v_uid
      and not exists (select 1 from public.ledger l
                      where l.user_id = v_uid and l.id = rd.ledger_id
                        and l.reason = 'reward' and l.coins_delta = -rd.cost and l.ref_id = rd.id)
    union all
    select l.ref_id, l.id, -l.coins_delta
    from public.ledger l
    where l.user_id = v_uid and l.reason = 'reward'
      and not exists (select 1 from public.redemptions rd
                      where rd.user_id = v_uid and rd.id = l.ref_id and rd.ledger_id = l.id)
  )
  select 'redemption_ledger'::text, (select count(*) from bad),
         coalesce((select jsonb_agg(to_jsonb(s)) from (select * from bad limit 5) s), '[]'::jsonb);

  -- C8: ref ที่ไม่มีอยู่ — quest/redemption ต้องมีจริง; task/goal ที่ลบแล้วไม่นับ
  return query
  with bad as (
    select l.id, l.ref_type, l.ref_id
    from public.ledger l
    where l.user_id = v_uid
      and ((l.ref_type = 'redemption' and not exists (
                 select 1 from public.redemptions rd where rd.user_id = v_uid and rd.id = l.ref_id))
           or (l.ref_type = 'task' and l.ref_id is null)
           or (l.ref_type = 'quest' and not exists (
                 select 1 from public.quests q where q.user_id = v_uid and q.id = l.ref_id)))
  )
  select 'orphan_refs'::text, (select count(*) from bad),
         coalesce((select jsonb_agg(to_jsonb(s)) from (select * from bad limit 5) s), '[]'::jsonb);

  -- C9: timer ที่ quest ไม่ใช่ minutes หรือเก่ากว่า 24 ชม. (คำเตือน)
  return query
  with bad as (
    select t.quest_id, t.started_at, q.goal_type
    from public.active_timers t
    join public.quests q on q.user_id = t.user_id and q.id = t.quest_id
    where t.user_id = v_uid and (q.goal_type <> 'minutes' or t.started_at < now() - interval '24 hours')
  )
  select 'timer_valid'::text, (select count(*) from bad),
         coalesce((select jsonb_agg(to_jsonb(s)) from (select * from bad limit 5) s), '[]'::jsonb);

  -- C10: ข้อมูล (ไม่ใช่ข้อผิด)
  return query
  with daily as (
    select l.effective_date as d, sum(l.coins_delta) as s from public.ledger l
    where l.user_id = v_uid group by l.effective_date
  ), running as (
    select d, sum(s) over (order by d) as r from daily
  )
  select 'balance_info'::text, 0::bigint,
         jsonb_build_object(
           'balance', coalesce((select sum(l.coins_delta) from public.ledger l where l.user_id = v_uid), 0),
           'negative_days', (select count(*) from running where r < 0));
end;
$$;
