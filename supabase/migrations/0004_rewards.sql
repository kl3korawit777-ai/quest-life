-- 0004_rewards.sql  (Phase 3)
-- docs/backend.md: §2.1 (rewards, redemptions), 5.4 (redeem_reward, get_coin_history), 5.6 (get_today v3, check_ledger v3 C7)

-- ===========================================================================
-- rewards
-- ===========================================================================
create table public.rewards (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title           text not null check (char_length(title) between 1 and 60),
  icon_key        text not null check (char_length(icon_key) between 1 and 30),
  cost            int  not null check (cost between 1 and 1000000),
  type            text not null check (type in ('repeat', 'once', 'stock')),
  stock_remaining int,
  archived_at     timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint rewards_user_id_id_key unique (user_id, id),
  constraint rewards_stock_by_type check (
    (type = 'repeat' and stock_remaining is null)
    or (type in ('once', 'stock') and stock_remaining is not null and stock_remaining >= 0))
);
create index rewards_user_active_idx on public.rewards (user_id, cost) where archived_at is null;

create table public.redemptions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  reward_id    uuid not null,
  reward_title text not null,
  cost         int  not null,
  ledger_id    uuid not null,
  created_at   timestamptz not null default now(),
  constraint redemptions_user_id_id_key unique (user_id, id),
  constraint redemptions_ledger_id_key unique (ledger_id),
  constraint redemptions_reward_fk foreign key (user_id, reward_id)
    references public.rewards (user_id, id) on delete restrict,
  constraint redemptions_ledger_fk foreign key (user_id, ledger_id)
    references public.ledger (user_id, id)
);
create index redemptions_user_created_idx on public.redemptions (user_id, created_at desc);

create trigger rewards_touch_updated_at before update on public.rewards
  for each row execute function app_private.touch_updated_at();

alter table public.rewards     enable row level security;  alter table public.rewards     force row level security;
alter table public.redemptions enable row level security;  alter table public.redemptions force row level security;
revoke all on public.rewards, public.redemptions from public, anon, authenticated;

grant select on public.rewards, public.redemptions to authenticated;
grant insert (title, icon_key, cost, type, stock_remaining) on public.rewards to authenticated;
grant update (title, icon_key, cost, stock_remaining, archived_at) on public.rewards to authenticated;

create policy rewards_select on public.rewards for select to authenticated using (user_id = (select auth.uid()));
create policy rewards_insert on public.rewards for insert to authenticated with check (user_id = (select auth.uid()));
create policy rewards_update on public.rewards for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy redemptions_select on public.redemptions for select to authenticated using (user_id = (select auth.uid()));

-- ===========================================================================
-- redeem_reward
-- ===========================================================================
create or replace function app_private.redeem_reward_at(p_uid uuid, p_reward_id uuid, p_request_id uuid, p_at timestamptz)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_args   jsonb := jsonb_build_object('p_reward_id', p_reward_id);
  v_replay jsonb;
  r        public.rewards%rowtype;
  v_bal    int;
  v_rid    uuid := gen_random_uuid();
  v_lid    uuid := gen_random_uuid();
  v_result jsonb;
begin
  v_replay := app_private.begin_request(p_uid, p_request_id, 'redeem_reward', v_args);
  if v_replay is not null then return v_replay || '{"replayed":true}'::jsonb; end if;

  select * into r from public.rewards where id = p_reward_id and user_id = p_uid for update;
  if not found then perform app_private.raise_error('not_found'); end if;
  if r.archived_at is not null then perform app_private.raise_error('reward_archived'); end if;
  if r.type <> 'repeat' and r.stock_remaining <= 0 then perform app_private.raise_error('reward_sold_out'); end if;

  v_bal := app_private.balance(p_uid);
  if v_bal < r.cost then
    perform app_private.raise_error('insufficient_coins', jsonb_build_object('balance', v_bal, 'cost', r.cost));
  end if;

  insert into public.ledger (id, user_id, coins_delta, reason, ref_type, ref_id, effective_date, client_request_id, created_at)
  values (v_lid, p_uid, -r.cost, 'reward', 'redemption', v_rid, public.period_day(p_uid, p_at), p_request_id, p_at);
  insert into public.redemptions (id, user_id, reward_id, reward_title, cost, ledger_id, created_at)
  values (v_rid, p_uid, r.id, r.title, r.cost, v_lid, p_at);
  if r.type <> 'repeat' then
    update public.rewards set stock_remaining = stock_remaining - 1 where id = r.id;
  end if;

  v_result := jsonb_build_object(
    'ok', true, 'replayed', false, 'redemption_id', v_rid, 'cost', r.cost,
    'balance', v_bal - r.cost,
    'stock_remaining', case when r.type = 'repeat' then null else r.stock_remaining - 1 end);
  perform app_private.finish_request(p_uid, p_request_id, 'redeem_reward', v_args, v_result);
  return v_result;
end;
$$;
revoke all on function app_private.redeem_reward_at(uuid, uuid, uuid, timestamptz) from public, anon, authenticated;

create or replace function public.redeem_reward(p_reward_id uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  return app_private.redeem_reward_at(auth.uid(), p_reward_id, p_request_id, now());
end; $$;
revoke all on function public.redeem_reward(uuid, uuid) from public, anon;
grant execute on function public.redeem_reward(uuid, uuid) to authenticated;

-- ===========================================================================
-- get_coin_history (SECURITY INVOKER)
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
        when 'goal'   then 'เป้าหมาย'
        else 'ปรับยอด'
      end as label
    from public.ledger l
    left join public.tasks t on l.reason = 'task' and t.user_id = l.user_id and t.id = l.ref_id
    left join public.quests q on l.reason = 'quest' and q.user_id = l.user_id and q.id = l.ref_id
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


-- get_today v3 (signature เดิม): + nearest_reward
create or replace function public.get_today(p_at timestamptz default now())
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_uid     uuid := auth.uid();
  v_day     date;
  v_balance int;
  v_gain    int;
  v_open    jsonb;
  v_done    jsonb;
  v_quests  jsonb;
  v_timer   jsonb;
  v_nearest jsonb;
begin
  if v_uid is null then
    raise exception using errcode = 'P0001', message = 'unauthenticated';
  end if;
  v_day := public.period_day(v_uid, p_at);

  select coalesce(sum(l.coins_delta), 0)::int into v_balance
  from public.ledger l where l.user_id = v_uid;

  select coalesce(sum(l.coins_delta), 0)::int into v_gain
  from public.ledger l
  where l.user_id = v_uid and l.effective_date = v_day and l.reason <> 'reward';

  select coalesce(jsonb_agg(jsonb_build_object(
      'id', t.id, 'title', t.title, 'notes', t.notes,
      'category', case when c.id is null then null
                       else jsonb_build_object('id', c.id, 'name', c.name, 'color', c.color) end,
      'due_date', t.due_date, 'due_time', t.due_time, 'difficulty', t.difficulty,
      'coins', t.coins, 'completed_at', t.completed_at, 'created_at', t.created_at
    ) order by t.due_date asc nulls last, t.created_at asc, t.id), '[]'::jsonb)
  into v_open
  from public.tasks t
  left join public.categories c on c.user_id = t.user_id and c.id = t.category_id
  where t.user_id = v_uid and t.completed_at is null
    and (t.due_date is null or t.due_date <= v_day + 1);

  select coalesce(jsonb_agg(jsonb_build_object(
      'id', t.id, 'title', t.title, 'notes', t.notes,
      'category', case when c.id is null then null
                       else jsonb_build_object('id', c.id, 'name', c.name, 'color', c.color) end,
      'due_date', t.due_date, 'due_time', t.due_time, 'difficulty', t.difficulty,
      'coins', t.coins, 'completed_at', t.completed_at, 'created_at', t.created_at
    ) order by t.completed_at desc, t.id), '[]'::jsonb)
  into v_done
  from public.tasks t
  left join public.categories c on c.user_id = t.user_id and c.id = t.category_id
  where t.user_id = v_uid and t.completed_at is not null
    and public.period_day(v_uid, t.completed_at) = v_day;

  select coalesce(jsonb_agg(x.j order by x.so, x.ca, x.id), '[]'::jsonb) into v_quests
  from (
    select q.sort_order as so, q.created_at as ca, q.id,
      jsonb_build_object(
        'id', q.id, 'title', q.title,
        'category', case when c.id is null then null
                         else jsonb_build_object('id', c.id, 'name', c.name, 'color', c.color) end,
        'goal_type', q.goal_type, 'goal_value', q.goal_value, 'coins', q.coins,
        'schedule', q.schedule, 'period_key', k.pkey,
        'progress', p.today, 'day_done', p.today >= q.goal_value,
        'completed', exists (select 1 from public.quest_completions qc
                             where qc.user_id = v_uid and qc.quest_id = q.id and qc.period_key = k.pkey),
        'week_days_done', case when q.schedule ->> 'kind' = 'times_per_week' then w.done end,
        'week_target', case when q.schedule ->> 'kind' = 'times_per_week' then (q.schedule ->> 'n')::int end,
        'today_logs', coalesce((
          select jsonb_agg(jsonb_build_object('id', l.id, 'value', l.value, 'source', l.source,
                                              'created_at', l.created_at) order by l.created_at, l.id)
          from public.quest_logs l
          where l.user_id = v_uid and l.quest_id = q.id and l.log_date = v_day), '[]'::jsonb)
      ) as j
    from public.quests q
    left join public.categories c on c.user_id = q.user_id and c.id = q.category_id
    cross join lateral (select public.period_key_pure(v_day, q.schedule ->> 'kind') as pkey) k
    cross join lateral (
      select coalesce(sum(l.value), 0)::int as today from public.quest_logs l
      where l.user_id = v_uid and l.quest_id = q.id and l.log_date = v_day) p
    cross join lateral (
      select count(*)::int as done from (
        select 1 from public.quest_logs l, public.period_bounds(v_day, q.schedule ->> 'kind') b
        where l.user_id = v_uid and l.quest_id = q.id
          and l.log_date between b.period_start and b.period_end
        group by l.log_date having sum(l.value) >= q.goal_value) s) w
    where q.user_id = v_uid and q.archived_at is null and q.active
      and public.is_due_on(q.schedule, q.start_date, q.end_date, v_day)
  ) x;

  select jsonb_build_object('quest_id', tm.quest_id, 'title', q.title, 'started_at', tm.started_at)
  into v_timer
  from public.active_timers tm
  join public.quests q on q.user_id = tm.user_id and q.id = tm.quest_id
  where tm.user_id = v_uid;

  -- รางวัลที่ยังแลกได้ ราคาต่ำสุดที่ >= balance; ไม่มี → ราคาต่ำสุด; ไม่มีรางวัล → null
  select jsonb_build_object('id', r.id, 'title', r.title, 'cost', r.cost, 'icon_key', r.icon_key)
  into v_nearest
  from public.rewards r
  where r.user_id = v_uid and r.archived_at is null and (r.type = 'repeat' or r.stock_remaining > 0)
  order by (r.cost >= v_balance) desc, r.cost asc, r.id
  limit 1;

  return jsonb_build_object(
    'day', v_day,
    'server_now', p_at,
    'balance', v_balance,
    'today_gain', v_gain,
    'timer', v_timer,
    'nearest_reward', v_nearest,
    'quests', v_quests,
    'tasks', jsonb_build_object('open', v_open, 'done_today', v_done)
  );
end;
$$;

-- check_ledger v3: + C7, C8 ตรวจ redemption ที่มีอยู่จริง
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

  -- C5: สถานะ task กับ award ค้าง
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

  -- C8: ref ที่ไม่มีอยู่ — quest ต้องมีจริง; redemption/goal ยังไม่มีตาราง (Phase 3/8 จะแทนที่)
  return query
  with bad as (
    select l.id, l.ref_type, l.ref_id
    from public.ledger l
    where l.user_id = v_uid
      and (l.ref_type = 'goal'
           or (l.ref_type = 'redemption' and not exists (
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
