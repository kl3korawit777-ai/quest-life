-- 0002_tasks_ledger.sql  (Phase 1)
-- docs/backend.md: §2.0, 2.1 (categories, tasks, ledger, request_log), 2.2, 3, 5.0, 5.1, 5.6 (get_today v1, check_ledger v1)
-- ทุกอย่างเป็น additive: CREATE ใหม่เท่านั้น

-- ===========================================================================
-- categories
-- ===========================================================================
create table public.categories (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 30),
  color       text not null check (color ~ '^#[0-9a-fA-F]{6}$'),
  sort_order  int  not null default 0,
  archived_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint categories_user_id_id_key unique (user_id, id)
);
create unique index categories_user_name_active_key on public.categories (user_id, lower(name)) where archived_at is null;
create index categories_user_sort_active_idx on public.categories (user_id, sort_order) where archived_at is null;

-- ===========================================================================
-- tasks
-- ===========================================================================
create table public.tasks (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title        text not null check (char_length(title) between 1 and 120),
  notes        text check (char_length(notes) <= 2000),
  category_id  uuid,
  due_date     date,
  due_time     time,
  difficulty   text not null check (difficulty in ('easy', 'mid', 'hard')),
  coins        int  not null check (coins between 0 and 1000),
  completed_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint tasks_user_id_id_key unique (user_id, id),
  constraint tasks_due_time_needs_date check (due_time is null or due_date is not null),
  -- composite FK: FK check ข้าม RLS จึงต้องผูก user_id ด้วย (category_id ว่าง = ไม่ตรวจ)
  constraint tasks_category_fk foreign key (user_id, category_id)
    references public.categories (user_id, id) on delete restrict
);
create index tasks_user_due_idx on public.tasks (user_id, due_date);
create index tasks_user_completed_idx on public.tasks (user_id, completed_at) where completed_at is not null;

-- ===========================================================================
-- ledger (append-only)
-- ===========================================================================
create table public.ledger (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  coins_delta       int  not null check (coins_delta <> 0),
  reason            text not null check (reason in ('task', 'quest', 'reward', 'goal', 'adjust')),
  ref_type          text check (ref_type in ('task', 'quest', 'redemption', 'goal')),
  ref_id            uuid,   -- polymorphic ไม่มี FK (task/goal ลบได้ Coins ต้องคงอยู่)
  ref_key           text,   -- period_key สำหรับ quest
  reverses_id       uuid,
  effective_date    date not null,
  client_request_id uuid,
  created_at        timestamptz not null default now(),
  constraint ledger_user_id_id_key unique (user_id, id),
  constraint ledger_reverses_id_key unique (reverses_id),
  constraint ledger_reverses_fk foreign key (user_id, reverses_id) references public.ledger (user_id, id),
  constraint ledger_no_reverse_adjust check (reverses_id is null or reason <> 'adjust'),
  constraint ledger_ref_type_needed check (ref_type is not null or reason = 'adjust')
);
create index ledger_user_effective_idx on public.ledger (user_id, effective_date) include (coins_delta, reason);
create index ledger_user_balance_idx on public.ledger (user_id) include (coins_delta);
create index ledger_user_ref_idx on public.ledger (user_id, ref_type, ref_id, ref_key);

-- append-only ชั้นที่ 2: trigger กัน UPDATE / DELETE / TRUNCATE แม้เจ้าของตารางเรียก
-- อนุญาตเฉพาะเมื่อ set app.allow_ledger_delete = 'on' (ไว้ลบ user อย่างจงใจใน SQL editor)
create or replace function app_private.ledger_append_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if coalesce(current_setting('app.allow_ledger_delete', true), '') = 'on' then
    if tg_op = 'UPDATE' then return new; end if;
    if tg_op = 'DELETE' then return old; end if;
    return null;
  end if;
  raise exception 'ledger is append-only' using errcode = '55000';
end;
$$;
revoke all on function app_private.ledger_append_only() from public, anon, authenticated;

create trigger ledger_no_update_delete
  before update or delete on public.ledger
  for each row execute function app_private.ledger_append_only();
create trigger ledger_no_truncate
  before truncate on public.ledger
  for each statement execute function app_private.ledger_append_only();

-- ===========================================================================
-- request_log (idempotency) — ไม่มี GRANT/policy: เข้าถึงผ่านฟังก์ชัน DEFINER เท่านั้น
-- ===========================================================================
create table public.request_log (
  user_id           uuid not null references auth.users (id) on delete cascade,
  client_request_id uuid not null,
  rpc               text not null,
  args_hash         text not null,
  result            jsonb not null,
  created_at        timestamptz not null default now(),
  primary key (user_id, client_request_id)
);

-- ===========================================================================
-- updated_at triggers
-- ===========================================================================
create trigger categories_touch_updated_at before update on public.categories
  for each row execute function app_private.touch_updated_at();
create trigger tasks_touch_updated_at before update on public.tasks
  for each row execute function app_private.touch_updated_at();

-- ===========================================================================
-- RLS + สิทธิ์ (REVOKE ALL ก่อน GRANT)
-- ===========================================================================
alter table public.categories  enable row level security;  alter table public.categories  force row level security;
alter table public.tasks       enable row level security;  alter table public.tasks       force row level security;
alter table public.ledger      enable row level security;  alter table public.ledger      force row level security;
alter table public.request_log enable row level security;  alter table public.request_log force row level security;

revoke all on public.categories, public.tasks, public.ledger, public.request_log from public, anon, authenticated;

grant select on public.categories to authenticated;
grant insert (name, color, sort_order) on public.categories to authenticated;
grant update (name, color, sort_order, archived_at) on public.categories to authenticated;

grant select, delete on public.tasks to authenticated;
grant insert (title, notes, category_id, due_date, due_time, difficulty, coins) on public.tasks to authenticated;
grant update (title, notes, category_id, due_date, due_time, difficulty, coins) on public.tasks to authenticated;

grant select on public.ledger to authenticated;

create policy categories_select on public.categories for select to authenticated using (user_id = (select auth.uid()));
create policy categories_insert on public.categories for insert to authenticated with check (user_id = (select auth.uid()));
create policy categories_update on public.categories for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy tasks_select on public.tasks for select to authenticated using (user_id = (select auth.uid()));
create policy tasks_insert on public.tasks for insert to authenticated with check (user_id = (select auth.uid()));
create policy tasks_update on public.tasks for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy tasks_delete on public.tasks for delete to authenticated using (user_id = (select auth.uid()));

create policy ledger_select on public.ledger for select to authenticated using (user_id = (select auth.uid()));

-- ===========================================================================
-- Helpers (app_private) — ไม่ expose ให้ client
-- ===========================================================================
create or replace function app_private.lock_user(p_uid uuid)
returns void
language sql
set search_path = ''
as $$ select pg_advisory_xact_lock(hashtextextended(p_uid::text, 0)) $$;

-- ขั้น 1–3 ของ §5.0: ตรวจ uid, ล็อกผู้ใช้, ค้น request_log
-- คืน result เดิมเมื่อ replay; null เมื่อเป็นคำขอใหม่; rpc/args_hash ไม่ตรง → invalid_input
create or replace function app_private.begin_request(p_uid uuid, p_request_id uuid, p_rpc text, p_args jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_row  public.request_log%rowtype;
  v_hash text := md5(coalesce(p_args, '{}'::jsonb)::text);
begin
  if p_uid is null then perform app_private.raise_error('unauthenticated'); end if;
  if p_request_id is null then perform app_private.raise_error('invalid_input'); end if;
  perform app_private.lock_user(p_uid);
  select * into v_row from public.request_log where user_id = p_uid and client_request_id = p_request_id;
  if found then
    if v_row.rpc <> p_rpc or v_row.args_hash <> v_hash then
      perform app_private.raise_error('invalid_input');
    end if;
    return v_row.result;
  end if;
  return null;
end;
$$;

-- ขั้น 5 ของ §5.0
create or replace function app_private.finish_request(p_uid uuid, p_request_id uuid, p_rpc text, p_args jsonb, p_result jsonb)
returns void
language sql
set search_path = ''
as $$
  insert into public.request_log (user_id, client_request_id, rpc, args_hash, result)
  values (p_uid, p_request_id, p_rpc, md5(coalesce(p_args, '{}'::jsonb)::text), p_result)
$$;

create or replace function app_private.balance(p_uid uuid)
returns int
language sql
stable
set search_path = ''
as $$ select coalesce(sum(coins_delta), 0)::int from public.ledger where user_id = p_uid $$;

-- แถวบวกที่ยังไม่ถูก reverse ของ ref นี้ (ใช้ใน award / reverse_latest)
create or replace function app_private.award(
  p_uid uuid, p_coins int, p_reason text, p_ref_type text, p_ref_id uuid, p_ref_key text,
  p_eff date, p_req uuid, p_at timestamptz default now()
) returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if p_coins is null or p_coins = 0 then return null; end if;
  -- ข้ามถ้ามี award ค้างอยู่แล้ว (กันได้ Coins ซ้ำ เช่น untick โดยไม่คืนแล้ว tick ใหม่)
  if exists (
    select 1 from public.ledger l
    where l.user_id = p_uid and l.ref_type = p_ref_type and l.ref_id = p_ref_id
      and l.ref_key is not distinct from p_ref_key
      and l.coins_delta > 0 and l.reverses_id is null
      and not exists (select 1 from public.ledger r where r.reverses_id = l.id and r.user_id = p_uid)
  ) then
    return null;
  end if;
  insert into public.ledger (user_id, coins_delta, reason, ref_type, ref_id, ref_key, effective_date, client_request_id, created_at)
  values (p_uid, p_coins, p_reason, p_ref_type, p_ref_id, p_ref_key, p_eff, p_req, p_at)
  returning id into v_id;
  return v_id;
end;
$$;

-- reverse แถว award ล่าสุดที่ยังค้างของ ref นี้ ใช้ effective_date เดิม; คืน coins_delta ของแถว reversal (0 = ไม่มีอะไรให้ reverse)
create or replace function app_private.reverse_latest(
  p_uid uuid, p_ref_type text, p_ref_id uuid, p_ref_key text, p_req uuid default null, p_at timestamptz default now()
) returns int
language plpgsql
set search_path = ''
as $$
declare
  o public.ledger%rowtype;
begin
  select l.* into o from public.ledger l
  where l.user_id = p_uid and l.ref_type = p_ref_type and l.ref_id = p_ref_id
    and l.ref_key is not distinct from p_ref_key
    and l.coins_delta > 0 and l.reverses_id is null
    and not exists (select 1 from public.ledger r where r.reverses_id = l.id and r.user_id = p_uid)
  order by l.created_at desc, l.id desc
  limit 1;
  if not found then return 0; end if;
  insert into public.ledger (user_id, coins_delta, reason, ref_type, ref_id, ref_key, reverses_id, effective_date, client_request_id, created_at)
  values (p_uid, -o.coins_delta, o.reason, o.ref_type, o.ref_id, o.ref_key, o.id, o.effective_date, p_req, p_at);
  return -o.coins_delta;
end;
$$;

create or replace function app_private.refund_on_untick(p_uid uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((select (p.settings->>'refund_on_untick')::boolean from public.profiles p where p.user_id = p_uid), true)
$$;

revoke all on function app_private.lock_user(uuid) from public, anon, authenticated;
revoke all on function app_private.begin_request(uuid, uuid, text, jsonb) from public, anon, authenticated;
revoke all on function app_private.finish_request(uuid, uuid, text, jsonb, jsonb) from public, anon, authenticated;
revoke all on function app_private.balance(uuid) from public, anon, authenticated;
revoke all on function app_private.award(uuid, int, text, text, uuid, text, date, uuid, timestamptz) from public, anon, authenticated;
revoke all on function app_private.reverse_latest(uuid, text, uuid, text, uuid, timestamptz) from public, anon, authenticated;
revoke all on function app_private.refund_on_untick(uuid) from public, anon, authenticated;

-- ===========================================================================
-- งานที่ทำจริง (_at = ฉีดเวลาให้ test) — รับ p_uid เพราะ auth.uid() ใช้ไม่ได้นอก request
-- ===========================================================================
create or replace function app_private.complete_task_at(p_uid uuid, p_task_id uuid, p_request_id uuid, p_at timestamptz)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_args   jsonb := jsonb_build_object('p_task_id', p_task_id);
  v_replay jsonb;
  t        public.tasks%rowtype;
  v_id     uuid;
  v_delta  int;
  v_result jsonb;
begin
  v_replay := app_private.begin_request(p_uid, p_request_id, 'complete_task', v_args);
  if v_replay is not null then return v_replay || '{"replayed":true}'::jsonb; end if;

  select * into t from public.tasks where id = p_task_id and user_id = p_uid for update;
  if not found then perform app_private.raise_error('not_found'); end if;
  if t.completed_at is not null then perform app_private.raise_error('already_completed'); end if;

  update public.tasks set completed_at = p_at where id = t.id;
  v_id := app_private.award(p_uid, t.coins, 'task', 'task', t.id, null, public.period_day(p_uid, p_at), p_request_id, p_at);
  v_delta := case when v_id is null then 0 else t.coins end;

  v_result := jsonb_build_object(
    'ok', true, 'replayed', false, 'task_id', t.id, 'completed_at', p_at,
    'coins_delta', v_delta, 'balance', app_private.balance(p_uid));
  perform app_private.finish_request(p_uid, p_request_id, 'complete_task', v_args, v_result);
  return v_result;
end;
$$;

create or replace function app_private.uncomplete_task_at(p_uid uuid, p_task_id uuid, p_request_id uuid, p_at timestamptz)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_args   jsonb := jsonb_build_object('p_task_id', p_task_id);
  v_replay jsonb;
  t        public.tasks%rowtype;
  v_delta  int := 0;
  v_result jsonb;
begin
  v_replay := app_private.begin_request(p_uid, p_request_id, 'uncomplete_task', v_args);
  if v_replay is not null then return v_replay || '{"replayed":true}'::jsonb; end if;

  select * into t from public.tasks where id = p_task_id and user_id = p_uid for update;
  if not found then perform app_private.raise_error('not_found'); end if;
  if t.completed_at is null then perform app_private.raise_error('not_completed'); end if;

  update public.tasks set completed_at = null where id = t.id;
  -- จำนวนที่คืนคือค่าตอน award ไม่ใช่ tasks.coins ปัจจุบัน
  if app_private.refund_on_untick(p_uid) then
    v_delta := app_private.reverse_latest(p_uid, 'task', t.id, null, p_request_id, p_at);
  end if;

  v_result := jsonb_build_object(
    'ok', true, 'replayed', false, 'task_id', t.id,
    'coins_delta', v_delta, 'balance', app_private.balance(p_uid));
  perform app_private.finish_request(p_uid, p_request_id, 'uncomplete_task', v_args, v_result);
  return v_result;
end;
$$;

revoke all on function app_private.complete_task_at(uuid, uuid, uuid, timestamptz) from public, anon, authenticated;
revoke all on function app_private.uncomplete_task_at(uuid, uuid, uuid, timestamptz) from public, anon, authenticated;

-- ===========================================================================
-- RPC ที่ client เรียก (signature ล็อกแล้ว)
-- ===========================================================================
create or replace function public.complete_task(p_task_id uuid, p_request_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  return app_private.complete_task_at(auth.uid(), p_task_id, p_request_id, now());
end;
$$;

create or replace function public.uncomplete_task(p_task_id uuid, p_request_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  return app_private.uncomplete_task_at(auth.uid(), p_task_id, p_request_id, now());
end;
$$;

revoke all on function public.complete_task(uuid, uuid) from public, anon;
revoke all on function public.uncomplete_task(uuid, uuid) from public, anon;
grant execute on function public.complete_task(uuid, uuid) to authenticated;
grant execute on function public.uncomplete_task(uuid, uuid) to authenticated;

-- ===========================================================================
-- get_today v1 (SECURITY INVOKER) — signature ล็อก: get_today(p_at timestamptz default now())
-- phase ถัดไปเพิ่ม key ด้วย CREATE OR REPLACE signature เดิม
-- ===========================================================================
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
begin
  if v_uid is null then
    raise exception using errcode = 'P0001', message = 'unauthenticated';
  end if;
  v_day := public.period_day(v_uid, p_at);

  select coalesce(sum(l.coins_delta), 0)::int into v_balance
  from public.ledger l where l.user_id = v_uid;

  -- เฉพาะที่ได้ (reason ≠ reward) ที่ effective_date = วันนี้ สุทธิหลัง reversal (reversal ใช้ effective_date เดิม)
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

  return jsonb_build_object(
    'day', v_day,
    'server_now', p_at,
    'balance', v_balance,
    'today_gain', v_gain,
    'tasks', jsonb_build_object('open', v_open, 'done_today', v_done)
  );
end;
$$;
revoke all on function public.get_today(timestamptz) from public, anon;
grant execute on function public.get_today(timestamptz) to authenticated;

-- ===========================================================================
-- check_ledger v1 (SECURITY INVOKER; เห็นเฉพาะแถวของผู้เรียกผ่าน RLS)
-- C2 double_award, C3 bad_reversal, C4 reversal_of_reversal, C5 task_goal_state (เฉพาะ task),
-- C8 orphan_refs, C10 balance_info (ข้อมูล: violations = 0 เสมอ)
-- signature ล็อก: check_ledger() → table(check_name, violations, sample)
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
begin
  if v_uid is null then
    raise exception using errcode = 'P0001', message = 'unauthenticated';
  end if;
  v_refund := coalesce((select (p.settings->>'refund_on_untick')::boolean from public.profiles p where p.user_id = v_uid), true);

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

  -- C5: สถานะ task กับ award ค้าง (refund=true: done ต้องมี 1, ไม่ done ต้องมี 0; refund=false: done ต้องมี ≥ 1)
  -- งาน coins = 0 ไม่มี award ได้ (award ข้ามเมื่อ 0)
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

  -- C8: ref ที่ไม่มีอยู่ — v1 ยังไม่มีตาราง quest/redemption/goal จึงถือว่าแถวชนิดนั้นเป็น orphan;
  -- task ที่ถูกลบไม่นับ แต่ ref_id ต้องไม่ว่าง
  return query
  with bad as (
    select l.id, l.ref_type, l.ref_id
    from public.ledger l
    where l.user_id = v_uid
      and (l.ref_type in ('quest', 'redemption', 'goal') or (l.ref_type = 'task' and l.ref_id is null))
  )
  select 'orphan_refs'::text, (select count(*) from bad),
         coalesce((select jsonb_agg(to_jsonb(s)) from (select * from bad limit 5) s), '[]'::jsonb);

  -- C10: ข้อมูล (ไม่ใช่ข้อผิด): balance และจำนวนวันที่ยอดสะสมติดลบ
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
revoke all on function public.check_ledger() from public, anon;
grant execute on function public.check_ledger() to authenticated;
