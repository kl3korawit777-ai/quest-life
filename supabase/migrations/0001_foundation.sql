-- 0001_foundation.sql  (Phase 0)
-- แบบหลังบ้าน: quest-life-backend.md หัวข้อ 2.0, 2.1 (profiles), 4.1, 10
-- Schema app_private = helper ที่ไม่ expose ให้ PostgREST / authenticated
-- Schema public     = ตาราง + ฟังก์ชันที่ client หรือ CHECK/DEFAULT เรียกได้

-- ---------------------------------------------------------------------------
-- Schema ส่วนตัว
-- ---------------------------------------------------------------------------
create schema if not exists app_private;
revoke all on schema app_private from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Error helper: MESSAGE = รหัส error, DETAIL = json (ถ้ามี)
-- ---------------------------------------------------------------------------
create or replace function app_private.raise_error(p_code text, p_detail jsonb default null)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if p_detail is null then
    raise exception using errcode = 'P0001', message = p_code;
  else
    raise exception using errcode = 'P0001', message = p_code, detail = p_detail::text;
  end if;
end;
$$;
revoke all on function app_private.raise_error(text, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- touch_updated_at (trigger function)
-- ---------------------------------------------------------------------------
create or replace function app_private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function app_private.touch_updated_at() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- is_valid_settings: ตรวจรูปแบบ profiles.settings (IMMUTABLE ใช้ใน CHECK)
-- ---------------------------------------------------------------------------
create or replace function public.is_valid_settings(s jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_keys constant text[] := array['theme','accent','glass_opacity','difficulty_coins','day_start','refund_on_untick'];
  v_level text;
  v_num numeric;
begin
  if s is null or jsonb_typeof(s) is distinct from 'object' then return false; end if;

  -- ต้องมีครบทุกคีย์ และห้ามมีคีย์แปลกปลอม
  if not (s ?& v_keys) then return false; end if;
  if exists (select 1 from jsonb_object_keys(s) k where k <> all (v_keys)) then return false; end if;

  -- theme
  if jsonb_typeof(s->'theme') is distinct from 'string' or (s->>'theme') not in ('light','dark','auto') then return false; end if;

  -- accent: #RRGGBB
  if jsonb_typeof(s->'accent') is distinct from 'string' or (s->>'accent') !~ '^#[0-9a-fA-F]{6}$' then return false; end if;

  -- glass_opacity: 0..1
  if jsonb_typeof(s->'glass_opacity') is distinct from 'number' then return false; end if;
  v_num := (s->>'glass_opacity')::numeric;
  if v_num < 0 or v_num > 1 then return false; end if;

  -- difficulty_coins: {easy, mid, hard} จำนวนเต็ม 0..1000 (ตรงกับ tasks.coins)
  if jsonb_typeof(s->'difficulty_coins') is distinct from 'object' then return false; end if;
  if exists (select 1 from jsonb_object_keys(s->'difficulty_coins') k where k not in ('easy','mid','hard')) then return false; end if;
  foreach v_level in array array['easy','mid','hard'] loop
    if jsonb_typeof(s->'difficulty_coins'->v_level) is distinct from 'number' then return false; end if;
    v_num := (s->'difficulty_coins'->>v_level)::numeric;
    if v_num <> trunc(v_num) or v_num < 0 or v_num > 1000 then return false; end if;
  end loop;

  -- day_start
  if jsonb_typeof(s->'day_start') is distinct from 'string' or (s->>'day_start') not in ('00:00','02:00','04:00','05:00') then return false; end if;

  -- refund_on_untick
  if jsonb_typeof(s->'refund_on_untick') is distinct from 'boolean' then return false; end if;

  return true;
end;
$$;
revoke all on function public.is_valid_settings(jsonb) from public, anon;
grant execute on function public.is_valid_settings(jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 40),
  settings     jsonb not null default jsonb_build_object(
                 'theme', 'light',
                 'accent', '#3B82F6',
                 'glass_opacity', 0.6,
                 'difficulty_coins', jsonb_build_object('easy', 5, 'mid', 10, 'hard', 20),
                 'day_start', '04:00',
                 'refund_on_untick', true
               ),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint profiles_settings_valid check (public.is_valid_settings(settings))
);

drop trigger if exists profiles_touch_updated_at on public.profiles;
create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row execute function app_private.touch_updated_at();

alter table public.profiles enable row level security;
alter table public.profiles force row level security;

revoke all on public.profiles from public, anon, authenticated;
grant select on public.profiles to authenticated;
grant update (display_name, settings) on public.profiles to authenticated;

drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Trigger สมัครสมาชิก: สร้าง profile อัตโนมัติ (ต้องเรียบง่ายที่สุด ถ้าพังจะสมัครไม่ได้)
-- ---------------------------------------------------------------------------
create or replace function app_private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (user_id, display_name)
  values (
    new.id,
    left(coalesce(nullif(split_part(coalesce(new.email, ''), '@', 1), ''), 'user'), 40)
  )
  on conflict (user_id) do nothing;
  return new;
end;
$$;
revoke all on function app_private.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function app_private.handle_new_user();

-- บัญชีที่สร้างไว้ก่อน migration นี้ (เช่นบัญชีของเจ้าของที่สร้างก่อนปิด signup)
insert into public.profiles (user_id, display_name)
select u.id,
       left(coalesce(nullif(split_part(coalesce(u.email, ''), '@', 1), ''), 'user'), 40)
from auth.users u
on conflict (user_id) do nothing;

-- ---------------------------------------------------------------------------
-- Period functions (หัวข้อ 4.1) — เขตเวลา Asia/Bangkok ตายตัว
-- ---------------------------------------------------------------------------

-- วันตามเวลาเริ่มวัน: 01:30 ของวันจันทร์ที่ day_start 04:00 = วันอาทิตย์
create or replace function public.period_day_pure(p_ts timestamptz, p_day_start time)
returns date
language sql
immutable
set search_path = ''
as $$
  select ((p_ts at time zone 'Asia/Bangkok') - (p_day_start - time '00:00'))::date
$$;

-- อ่าน day_start จาก profile (ไม่มี profile หรือ RLS ซ่อน → '04:00')
create or replace function public.period_day(p_user uuid, p_ts timestamptz)
returns date
language sql
stable
set search_path = ''
as $$
  select public.period_day_pure(
    p_ts,
    coalesce(
      (select (p.settings->>'day_start')::time from public.profiles p where p.user_id = p_user),
      time '04:00'
    )
  )
$$;

-- kind: daily | days → 'YYYY-MM-DD'; times_per_week → ISO 'IYYY-"W"IW'
create or replace function public.period_key_pure(p_day date, p_kind text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_kind in ('daily', 'days') then
    return to_char(p_day, 'YYYY-MM-DD');
  elsif p_kind = 'times_per_week' then
    return to_char(p_day, 'IYYY-"W"IW');
  end if;
  raise exception using errcode = 'P0001', message = 'invalid_input';
end;
$$;

create or replace function public.period_key(p_user uuid, p_ts timestamptz, p_kind text)
returns text
language sql
stable
set search_path = ''
as $$
  select public.period_key_pure(public.period_day(p_user, p_ts), p_kind)
$$;

-- ขอบเขตของ period: daily/days = [d, d]; times_per_week = จันทร์..อาทิตย์ (ISO)
create or replace function public.period_bounds(p_day date, p_kind text)
returns table (period_start date, period_end date)
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_kind in ('daily', 'days') then
    return query select p_day, p_day;
  elsif p_kind = 'times_per_week' then
    return query select
      (p_day - (extract(isodow from p_day)::int - 1)),
      (p_day - (extract(isodow from p_day)::int - 1)) + 6;
  else
    raise exception using errcode = 'P0001', message = 'invalid_input';
  end if;
end;
$$;

revoke all on function public.period_day_pure(timestamptz, time) from public, anon;
revoke all on function public.period_day(uuid, timestamptz) from public, anon;
revoke all on function public.period_key_pure(date, text) from public, anon;
revoke all on function public.period_key(uuid, timestamptz, text) from public, anon;
revoke all on function public.period_bounds(date, text) from public, anon;
grant execute on function public.period_day_pure(timestamptz, time) to authenticated;
grant execute on function public.period_day(uuid, timestamptz) to authenticated;
grant execute on function public.period_key_pure(date, text) to authenticated;
grant execute on function public.period_key(uuid, timestamptz, text) to authenticated;
grant execute on function public.period_bounds(date, text) to authenticated;
