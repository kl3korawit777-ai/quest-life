-- 0003_quests.sql  (Phase 2)
-- docs/backend.md: §2.1 (quests, quest_logs, quest_completions, active_timers), 3, 4, 5.2, 5.3, 5.6 (get_today v2, check_ledger v2)
-- additive: CREATE ใหม่ + CREATE OR REPLACE ของ get_today / check_ledger ด้วย signature เดิม

-- ===========================================================================
-- is_valid_schedule / is_due_on (public, IMMUTABLE, ไม่ throw)
-- ===========================================================================
create or replace function public.is_valid_schedule(s jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_kind text;
  v_len  int;
begin
  if s is null or jsonb_typeof(s) <> 'object' then return false; end if;
  if jsonb_typeof(s -> 'kind') is distinct from 'string' then return false; end if;
  v_kind := s ->> 'kind';

  if v_kind = 'daily' then
    return (select count(*) from jsonb_object_keys(s)) = 1;
  elsif v_kind = 'days' then
    if (select count(*) from jsonb_object_keys(s)) <> 2 then return false; end if;
    if jsonb_typeof(s -> 'weekdays') is distinct from 'array' then return false; end if;
    v_len := jsonb_array_length(s -> 'weekdays');
    if v_len < 1 or v_len > 7 then return false; end if;
    if exists (
      select 1 from jsonb_array_elements(s -> 'weekdays') e
      where jsonb_typeof(e) <> 'number'
         or not coalesce(case when jsonb_typeof(e) = 'number'
                              then (e #>> '{}')::numeric in (0, 1, 2, 3, 4, 5, 6) end, false)
    ) then
      return false;
    end if;
    return (select count(distinct e) from jsonb_array_elements(s -> 'weekdays') e) = v_len;
  elsif v_kind = 'times_per_week' then
    if (select count(*) from jsonb_object_keys(s)) <> 2 then return false; end if;
    if jsonb_typeof(s -> 'n') is distinct from 'number' then return false; end if;
    return (s ->> 'n')::numeric between 1 and 7 and (s ->> 'n')::numeric = trunc((s ->> 'n')::numeric);
  end if;
  return false;
end;
$$;

create or replace function public.is_due_on(p_schedule jsonb, p_start date, p_end date, p_day date)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_kind text := p_schedule ->> 'kind';
begin
  if p_day is null or p_start is null or p_day < p_start then return false; end if;
  if p_end is not null and p_day > p_end then return false; end if;
  if v_kind = 'daily' or v_kind = 'times_per_week' then return true; end if;
  if v_kind = 'days' then
    return (p_schedule -> 'weekdays') @> to_jsonb(extract(dow from p_day)::int);
  end if;
  return false;
end;
$$;

revoke all on function public.is_valid_schedule(jsonb) from public, anon;
revoke all on function public.is_due_on(jsonb, date, date, date) from public, anon;
grant execute on function public.is_valid_schedule(jsonb) to authenticated;
grant execute on function public.is_due_on(jsonb, date, date, date) to authenticated;

-- ===========================================================================
-- quests
-- ===========================================================================
create table public.quests (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 80),
  category_id uuid,
  goal_type   text not null check (goal_type in ('check', 'count', 'minutes')),
  goal_value  int  not null check (goal_value > 0 and goal_value <= 100000),
  schedule    jsonb not null check (public.is_valid_schedule(schedule)),
  coins       int  not null check (coins between 0 and 1000),
  start_date  date not null default public.period_day(auth.uid(), now()),
  end_date    date,
  active      boolean not null default true,
  archived_at timestamptz,
  sort_order  int  not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint quests_user_id_id_key unique (user_id, id),
  constraint quests_check_goal_one check (goal_type <> 'check' or goal_value = 1),
  constraint quests_end_after_start check (end_date is null or end_date >= start_date - 1),
  constraint quests_category_fk foreign key (user_id, category_id)
    references public.categories (user_id, id) on delete restrict
);
create index quests_user_active_idx on public.quests (user_id) where archived_at is null;

-- trigger: schedule.kind ห้ามเปลี่ยน; archive ตั้ง end_date
-- DEFINER เพราะต้องเรียก app_private.raise_error และอ่าน quest_logs ข้าม RLS (กรอง user_id เอง)
create or replace function app_private.quests_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_day date;
  v_end date;
begin
  if (new.schedule ->> 'kind') is distinct from (old.schedule ->> 'kind') then
    perform app_private.raise_error('invalid_input');
  end if;
  if new.goal_type is distinct from old.goal_type then
    perform app_private.raise_error('invalid_input');
  end if;
  if old.archived_at is null and new.archived_at is not null then
    v_day := public.period_day(new.user_id, now());
    v_end := case
      when exists (select 1 from public.quest_logs l
                   where l.user_id = new.user_id and l.quest_id = new.id and l.log_date = v_day)
      then v_day else v_day - 1 end;
    new.end_date := least(coalesce(new.end_date, v_end), v_end);
  end if;
  return new;
end;
$$;
revoke all on function app_private.quests_guard() from public, anon, authenticated;

-- ===========================================================================
-- quest_logs / quest_completions / active_timers
-- ===========================================================================
create table public.quest_logs (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  quest_id          uuid not null,
  log_date          date not null,
  value             int  not null check (value <> 0 and abs(value) <= 1440),
  source            text not null check (source in ('timer', 'manual')),
  started_at        timestamptz,
  ended_at          timestamptz,
  note              text check (char_length(note) <= 200),
  client_request_id uuid,
  created_at        timestamptz not null default now(),
  constraint quest_logs_user_id_id_key unique (user_id, id),
  constraint quest_logs_timer_shape check (
    source <> 'timer' or (value > 0 and started_at is not null and ended_at > started_at)),
  constraint quest_logs_quest_fk foreign key (user_id, quest_id)
    references public.quests (user_id, id) on delete restrict
);
create index quest_logs_user_date_idx on public.quest_logs (user_id, log_date) include (quest_id, value);
create index quest_logs_quest_date_idx on public.quest_logs (quest_id, log_date);

create table public.quest_completions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  quest_id     uuid not null,
  period_key   text not null,
  completed_on date not null,
  completed_at timestamptz not null default now(),
  constraint quest_completions_quest_period_key unique (quest_id, period_key),
  constraint quest_completions_quest_fk foreign key (user_id, quest_id)
    references public.quests (user_id, id) on delete restrict
);
create index quest_completions_user_on_idx on public.quest_completions (user_id, completed_on);

create table public.active_timers (
  user_id    uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  quest_id   uuid not null,
  started_at timestamptz not null default now(),
  constraint active_timers_quest_fk foreign key (user_id, quest_id)
    references public.quests (user_id, id) on delete restrict
);

create trigger quests_a_guard before update on public.quests
  for each row execute function app_private.quests_guard();
create trigger quests_touch_updated_at before update on public.quests
  for each row execute function app_private.touch_updated_at();

-- ===========================================================================
-- RLS + สิทธิ์
-- ===========================================================================
alter table public.quests            enable row level security;  alter table public.quests            force row level security;
alter table public.quest_logs        enable row level security;  alter table public.quest_logs        force row level security;
alter table public.quest_completions enable row level security;  alter table public.quest_completions force row level security;
alter table public.active_timers     enable row level security;  alter table public.active_timers     force row level security;

revoke all on public.quests, public.quest_logs, public.quest_completions, public.active_timers from public, anon, authenticated;

grant select on public.quests to authenticated;
grant insert (title, category_id, goal_type, goal_value, schedule, coins, active, sort_order) on public.quests to authenticated;
grant update (title, category_id, goal_value, schedule, coins, active, archived_at, sort_order) on public.quests to authenticated;
grant select on public.quest_logs, public.quest_completions, public.active_timers to authenticated;

create policy quests_select on public.quests for select to authenticated using (user_id = (select auth.uid()));
create policy quests_insert on public.quests for insert to authenticated with check (user_id = (select auth.uid()));
create policy quests_update on public.quests for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy quest_logs_select on public.quest_logs for select to authenticated using (user_id = (select auth.uid()));
create policy quest_completions_select on public.quest_completions for select to authenticated using (user_id = (select auth.uid()));
create policy active_timers_select on public.active_timers for select to authenticated using (user_id = (select auth.uid()));

-- ===========================================================================
-- recompute_completion (§4.3) — เรียกภายใต้ lock ของผู้ใช้แล้ว
-- ===========================================================================
create or replace function app_private.recompute_completion(
  p_uid uuid, p_quest_id uuid, p_day date, p_req uuid, p_at timestamptz
) returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  q        public.quests%rowtype;
  v_kind   text;
  v_key    text;
  v_lo     date;
  v_hi     date;
  v_met    boolean;
  v_done   int;
  v_has    boolean;
  v_delta  int := 0;
  v_change text := 'none';
  v_id     uuid;
begin
  select * into q from public.quests where id = p_quest_id and user_id = p_uid;
  if not found then perform app_private.raise_error('not_found'); end if;
  v_kind := q.schedule ->> 'kind';
  v_key := public.period_key_pure(p_day, v_kind);

  if v_kind = 'times_per_week' then
    select b.period_start, b.period_end into v_lo, v_hi from public.period_bounds(p_day, v_kind) b;
    select count(*) into v_done from (
      select 1 from public.quest_logs l
      where l.user_id = p_uid and l.quest_id = q.id and l.log_date between v_lo and v_hi
      group by l.log_date having sum(l.value) >= q.goal_value
    ) s;
    v_met := v_done >= (q.schedule ->> 'n')::int;
  else
    -- วันที่ไม่ถึงรอบ: เก็บ log ไว้แต่ไม่มี completion
    v_met := public.is_due_on(q.schedule, q.start_date, q.end_date, p_day)
      and coalesce((select sum(l.value) from public.quest_logs l
                    where l.user_id = p_uid and l.quest_id = q.id and l.log_date = p_day), 0) >= q.goal_value;
  end if;

  select exists (select 1 from public.quest_completions c
                 where c.user_id = p_uid and c.quest_id = q.id and c.period_key = v_key) into v_has;

  if v_met and not v_has then
    insert into public.quest_completions (user_id, quest_id, period_key, completed_on, completed_at)
    values (p_uid, q.id, v_key, p_day, p_at);
    v_id := app_private.award(p_uid, q.coins, 'quest', 'quest', q.id, v_key, p_day, p_req, p_at);
    v_change := 'awarded';
    if v_id is not null then v_delta := q.coins; end if;
  elsif not v_met and v_has then
    delete from public.quest_completions c
     where c.user_id = p_uid and c.quest_id = q.id and c.period_key = v_key;
    v_change := 'reversed';
    if app_private.refund_on_untick(p_uid) then
      v_delta := app_private.reverse_latest(p_uid, 'quest', q.id, v_key, p_req, p_at);
    end if;
  end if;

  return jsonb_build_object('period_key', v_key, 'completed', v_met,
                            'completion_change', v_change, 'coins_delta', v_delta);
end;
$$;
revoke all on function app_private.recompute_completion(uuid, uuid, date, uuid, timestamptz) from public, anon, authenticated;

create or replace function app_private.day_total(p_uid uuid, p_quest_id uuid, p_day date)
returns int
language sql
stable
set search_path = ''
as $$
  select coalesce(sum(l.value), 0)::int from public.quest_logs l
  where l.user_id = p_uid and l.quest_id = p_quest_id and l.log_date = p_day
$$;
revoke all on function app_private.day_total(uuid, uuid, date) from public, anon, authenticated;

-- ===========================================================================
-- log_quest
-- ===========================================================================
create or replace function app_private.log_quest_at(
  p_uid uuid, p_quest_id uuid, p_value int, p_request_id uuid, p_log_date date, p_note text, p_at timestamptz
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_args   jsonb := jsonb_build_object('p_quest_id', p_quest_id, 'p_value', p_value,
                                       'p_log_date', p_log_date, 'p_note', p_note);
  v_replay jsonb;
  q        public.quests%rowtype;
  v_today  date;
  v_day    date;
  v_before int;
  v_after  int;
  v_log    uuid;
  v_rc     jsonb;
  v_result jsonb;
begin
  v_replay := app_private.begin_request(p_uid, p_request_id, 'log_quest', v_args);
  if v_replay is not null then return v_replay || '{"replayed":true}'::jsonb; end if;

  select * into q from public.quests where id = p_quest_id and user_id = p_uid for update;
  if not found then perform app_private.raise_error('not_found'); end if;

  v_today := public.period_day(p_uid, p_at);
  v_day := coalesce(p_log_date, v_today);
  if v_day > v_today or v_day < v_today - 7 then perform app_private.raise_error('invalid_input'); end if;
  if q.archived_at is not null or not q.active then perform app_private.raise_error('quest_inactive'); end if;
  if not public.is_due_on(q.schedule, q.start_date, q.end_date, v_day) then perform app_private.raise_error('not_due'); end if;
  if p_value is null or p_value = 0 or abs(p_value) > 1440 then perform app_private.raise_error('invalid_input'); end if;
  if p_note is not null and char_length(p_note) > 200 then perform app_private.raise_error('invalid_input'); end if;

  v_before := app_private.day_total(p_uid, q.id, v_day);
  v_after := v_before + p_value;
  if q.goal_type = 'check' then
    if p_value not in (1, -1) then perform app_private.raise_error('invalid_input'); end if;
    if v_after not in (0, 1) then
      perform app_private.raise_error(case when p_value > 0 then 'already_completed' else 'not_completed' end);
    end if;
  elsif v_after < 0 then
    perform app_private.raise_error('invalid_input');
  end if;

  insert into public.quest_logs (user_id, quest_id, log_date, value, source, note, client_request_id, created_at)
  values (p_uid, q.id, v_day, p_value, 'manual', p_note, p_request_id, p_at)
  returning id into v_log;

  v_rc := app_private.recompute_completion(p_uid, q.id, v_day, p_request_id, p_at);

  v_result := jsonb_build_object(
    'ok', true, 'replayed', false, 'log_id', v_log,
    'period_key', v_rc ->> 'period_key', 'day_total', v_after,
    'completed', (v_rc ->> 'completed')::boolean,
    'completion_change', v_rc ->> 'completion_change',
    'coins_delta', (v_rc ->> 'coins_delta')::int,
    'balance', app_private.balance(p_uid));
  perform app_private.finish_request(p_uid, p_request_id, 'log_quest', v_args, v_result);
  return v_result;
end;
$$;

create or replace function app_private.delete_quest_log_at(p_uid uuid, p_log_id uuid, p_request_id uuid, p_at timestamptz)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_args   jsonb := jsonb_build_object('p_log_id', p_log_id);
  v_replay jsonb;
  l        public.quest_logs%rowtype;
  q        public.quests%rowtype;
  v_today  date;
  v_after  int;
  v_rc     jsonb;
  v_result jsonb;
begin
  v_replay := app_private.begin_request(p_uid, p_request_id, 'delete_quest_log', v_args);
  if v_replay is not null then return v_replay || '{"replayed":true}'::jsonb; end if;

  select * into l from public.quest_logs where id = p_log_id and user_id = p_uid for update;
  if not found then perform app_private.raise_error('not_found'); end if;
  select * into q from public.quests where id = l.quest_id and user_id = p_uid;

  v_today := public.period_day(p_uid, p_at);
  if l.log_date > v_today or l.log_date < v_today - 7 then perform app_private.raise_error('invalid_input'); end if;

  -- ตรวจผลรวมหลังลบ ก่อน DELETE จริง
  v_after := app_private.day_total(p_uid, q.id, l.log_date) - l.value;
  if q.goal_type = 'check' then
    if v_after not in (0, 1) then perform app_private.raise_error('invalid_input'); end if;
  elsif v_after < 0 then
    perform app_private.raise_error('invalid_input');
  end if;

  delete from public.quest_logs where id = l.id;
  v_rc := app_private.recompute_completion(p_uid, q.id, l.log_date, p_request_id, p_at);

  v_result := jsonb_build_object(
    'ok', true, 'replayed', false, 'log_id', l.id,
    'period_key', v_rc ->> 'period_key', 'day_total', v_after,
    'completed', (v_rc ->> 'completed')::boolean,
    'completion_change', v_rc ->> 'completion_change',
    'coins_delta', (v_rc ->> 'coins_delta')::int,
    'balance', app_private.balance(p_uid));
  perform app_private.finish_request(p_uid, p_request_id, 'delete_quest_log', v_args, v_result);
  return v_result;
end;
$$;

-- ===========================================================================
-- timer
-- ===========================================================================
create or replace function app_private.start_timer_at(p_uid uuid, p_quest_id uuid, p_request_id uuid, p_at timestamptz)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_args   jsonb := jsonb_build_object('p_quest_id', p_quest_id);
  v_replay jsonb;
  q        public.quests%rowtype;
  t        public.active_timers%rowtype;
  v_result jsonb;
begin
  v_replay := app_private.begin_request(p_uid, p_request_id, 'start_timer', v_args);
  if v_replay is not null then return v_replay || '{"replayed":true}'::jsonb; end if;

  select * into q from public.quests where id = p_quest_id and user_id = p_uid;
  if not found then perform app_private.raise_error('not_found'); end if;
  if q.archived_at is not null or not q.active then perform app_private.raise_error('quest_inactive'); end if;
  if q.goal_type <> 'minutes' then perform app_private.raise_error('invalid_input'); end if;

  select * into t from public.active_timers where user_id = p_uid;
  if found then
    perform app_private.raise_error('timer_already_running',
      jsonb_build_object('quest_id', t.quest_id, 'started_at', t.started_at));
  end if;

  insert into public.active_timers (user_id, quest_id, started_at) values (p_uid, q.id, p_at);

  v_result := jsonb_build_object('ok', true, 'replayed', false, 'quest_id', q.id,
                                 'started_at', p_at, 'server_now', p_at);
  perform app_private.finish_request(p_uid, p_request_id, 'start_timer', v_args, v_result);
  return v_result;
end;
$$;

create or replace function app_private.stop_timer_at(
  p_uid uuid, p_request_id uuid, p_confirm_long boolean, p_minutes_override int, p_at timestamptz
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_args    jsonb := jsonb_build_object('p_confirm_long', coalesce(p_confirm_long, false),
                                        'p_minutes_override', p_minutes_override);
  v_replay  jsonb;
  t         public.active_timers%rowtype;
  v_elapsed int;
  v_minutes int;
  v_day     date;
  v_log     uuid;
  v_rc      jsonb;
  v_result  jsonb;
begin
  v_replay := app_private.begin_request(p_uid, p_request_id, 'stop_timer', v_args);
  if v_replay is not null then return v_replay || '{"replayed":true}'::jsonb; end if;

  select * into t from public.active_timers where user_id = p_uid for update;
  if not found then perform app_private.raise_error('no_active_timer'); end if;

  v_elapsed := floor(extract(epoch from (p_at - t.started_at)) / 60)::int;
  if p_minutes_override is not null and (p_minutes_override < 0 or p_minutes_override > 1440) then
    perform app_private.raise_error('invalid_input', jsonb_build_object('elapsed_minutes', v_elapsed));
  end if;
  if v_elapsed > 360 and not coalesce(p_confirm_long, false) and p_minutes_override is null then
    perform app_private.raise_error('timer_needs_confirm', jsonb_build_object('elapsed_minutes', v_elapsed));
  end if;
  v_minutes := coalesce(p_minutes_override, v_elapsed);
  if v_minutes > 1440 or v_minutes < 0 then
    perform app_private.raise_error('invalid_input', jsonb_build_object('elapsed_minutes', v_elapsed));
  end if;

  delete from public.active_timers where user_id = p_uid;

  v_result := jsonb_build_object('ok', true, 'replayed', false, 'quest_id', t.quest_id,
                                 'minutes', v_minutes, 'log_id', null, 'coins_delta', 0,
                                 'completed', false, 'completion_change', 'none');
  if v_minutes >= 1 then
    -- log ทั้งก้อนลงวัน period ของ started_at (ข้าม day_start ก็ลงวันเริ่ม)
    v_day := public.period_day(p_uid, t.started_at);
    insert into public.quest_logs (user_id, quest_id, log_date, value, source, started_at, ended_at, client_request_id, created_at)
    values (p_uid, t.quest_id, v_day, v_minutes, 'timer', t.started_at, greatest(p_at, t.started_at + interval '1 second'), p_request_id, p_at)
    returning id into v_log;
    v_rc := app_private.recompute_completion(p_uid, t.quest_id, v_day, p_request_id, p_at);
    v_result := v_result || jsonb_build_object(
      'log_id', v_log, 'period_key', v_rc ->> 'period_key',
      'day_total', app_private.day_total(p_uid, t.quest_id, v_day),
      'completed', (v_rc ->> 'completed')::boolean,
      'completion_change', v_rc ->> 'completion_change',
      'coins_delta', (v_rc ->> 'coins_delta')::int);
  end if;
  v_result := v_result || jsonb_build_object('balance', app_private.balance(p_uid));
  perform app_private.finish_request(p_uid, p_request_id, 'stop_timer', v_args, v_result);
  return v_result;
end;
$$;

create or replace function app_private.cancel_timer_at(p_uid uuid, p_request_id uuid, p_at timestamptz)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_args   jsonb := '{}'::jsonb;
  v_replay jsonb;
  v_n      int;
  v_result jsonb;
begin
  v_replay := app_private.begin_request(p_uid, p_request_id, 'cancel_timer', v_args);
  if v_replay is not null then return v_replay || '{"replayed":true}'::jsonb; end if;
  delete from public.active_timers where user_id = p_uid;
  get diagnostics v_n = row_count;
  if v_n = 0 then perform app_private.raise_error('no_active_timer'); end if;
  v_result := jsonb_build_object('ok', true, 'replayed', false, 'balance', app_private.balance(p_uid));
  perform app_private.finish_request(p_uid, p_request_id, 'cancel_timer', v_args, v_result);
  return v_result;
end;
$$;

revoke all on function app_private.log_quest_at(uuid, uuid, int, uuid, date, text, timestamptz) from public, anon, authenticated;
revoke all on function app_private.delete_quest_log_at(uuid, uuid, uuid, timestamptz) from public, anon, authenticated;
revoke all on function app_private.start_timer_at(uuid, uuid, uuid, timestamptz) from public, anon, authenticated;
revoke all on function app_private.stop_timer_at(uuid, uuid, boolean, int, timestamptz) from public, anon, authenticated;
revoke all on function app_private.cancel_timer_at(uuid, uuid, timestamptz) from public, anon, authenticated;

-- ===========================================================================
-- RPC สาธารณะ (signature ล็อก)
-- ===========================================================================
create or replace function public.log_quest(
  p_quest_id uuid, p_value int, p_request_id uuid, p_log_date date default null, p_note text default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  return app_private.log_quest_at(auth.uid(), p_quest_id, p_value, p_request_id, p_log_date, p_note, now());
end; $$;

create or replace function public.delete_quest_log(p_log_id uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  return app_private.delete_quest_log_at(auth.uid(), p_log_id, p_request_id, now());
end; $$;

create or replace function public.start_timer(p_quest_id uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  return app_private.start_timer_at(auth.uid(), p_quest_id, p_request_id, now());
end; $$;

create or replace function public.stop_timer(
  p_request_id uuid, p_confirm_long boolean default false, p_minutes_override int default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  return app_private.stop_timer_at(auth.uid(), p_request_id, p_confirm_long, p_minutes_override, now());
end; $$;

create or replace function public.cancel_timer(p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  return app_private.cancel_timer_at(auth.uid(), p_request_id, now());
end; $$;

revoke all on function public.log_quest(uuid, int, uuid, date, text) from public, anon;
revoke all on function public.delete_quest_log(uuid, uuid) from public, anon;
revoke all on function public.start_timer(uuid, uuid) from public, anon;
revoke all on function public.stop_timer(uuid, boolean, int) from public, anon;
revoke all on function public.cancel_timer(uuid) from public, anon;
grant execute on function public.log_quest(uuid, int, uuid, date, text) to authenticated;
grant execute on function public.delete_quest_log(uuid, uuid) to authenticated;
grant execute on function public.start_timer(uuid, uuid) to authenticated;
grant execute on function public.stop_timer(uuid, boolean, int) to authenticated;
grant execute on function public.cancel_timer(uuid) to authenticated;

-- ===========================================================================
-- get_today v2 (signature เดิม)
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
  v_quests  jsonb;
  v_timer   jsonb;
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

  return jsonb_build_object(
    'day', v_day,
    'server_now', p_at,
    'balance', v_balance,
    'today_gain', v_gain,
    'timer', v_timer,
    'quests', v_quests,
    'tasks', jsonb_build_object('open', v_open, 'done_today', v_done)
  );
end;
$$;

-- ===========================================================================
-- check_ledger v2 (signature เดิม): + C1, C6, C9; C8 ตรวจ quest ที่มีอยู่จริง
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

  -- C8: ref ที่ไม่มีอยู่ — quest ต้องมีจริง; redemption/goal ยังไม่มีตาราง (Phase 3/8 จะแทนที่)
  return query
  with bad as (
    select l.id, l.ref_type, l.ref_id
    from public.ledger l
    where l.user_id = v_uid
      and (l.ref_type in ('redemption', 'goal')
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
