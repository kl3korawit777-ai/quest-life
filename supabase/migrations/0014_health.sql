-- 0014_health.sql  (Phase 11.2) — บันทึกสุขภาพรายวัน + สวิตช์ให้ผู้ช่วยเห็นข้อมูล + โควตาอ่านภาพ
-- เก็บเฉพาะตัวเลข ไม่เก็บภาพหน้าจอ

create table if not exists public.health_logs (
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day              date not null check (day between date '2000-01-01' and date '2100-12-31'),
  steps            int check (steps between 0 and 100000),
  calories         int check (calories between 0 and 20000),
  exercise_minutes int check (exercise_minutes between 0 and 1440),
  sleep_minutes    int check (sleep_minutes between 0 and 1440),
  heart_rate       int check (heart_rate between 20 and 250),
  stress           int check (stress between 0 and 100),
  water            int check (water between 0 and 50),
  energy           int check (energy between 1 and 5),
  note             text not null default '' check (char_length(note) <= 1000),
  updated_at       timestamptz not null default now(),
  primary key (user_id, day)
);

drop trigger if exists health_logs_touch on public.health_logs;
create trigger health_logs_touch before update on public.health_logs
  for each row execute function app_private.touch_updated_at();

alter table public.health_logs enable row level security;
alter table public.health_logs force row level security;

revoke all on public.health_logs from public, anon, authenticated;
grant select, delete on public.health_logs to authenticated;
grant insert (day, steps, calories, exercise_minutes, sleep_minutes, heart_rate, stress, water, energy, note)
  on public.health_logs to authenticated;
grant update (day, steps, calories, exercise_minutes, sleep_minutes, heart_rate, stress, water, energy, note)
  on public.health_logs to authenticated;

drop policy if exists health_logs_own on public.health_logs;
create policy health_logs_own on public.health_logs for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

alter table public.ai_prefs add column if not exists health boolean not null default false;
grant insert (health) on public.ai_prefs to authenticated;
grant update (health) on public.ai_prefs to authenticated;

alter table public.ai_usage add column if not exists image int not null default 0;

-- signature เดิม: เพิ่มชนิด image (10/วัน)
create or replace function public.ai_take(p_user uuid, p_kind text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_day date;
  v_n   int;
begin
  if p_kind is null or p_kind not in ('chat', 'summary', 'image') then
    perform app_private.raise_error('invalid_input');
  end if;
  v_day := public.period_day(p_user, now());
  insert into public.ai_usage as u (user_id, day, chat, summary, image)
  values (p_user, v_day, (p_kind = 'chat')::int, (p_kind = 'summary')::int, (p_kind = 'image')::int)
  on conflict (user_id, day) do update
    set chat = u.chat + excluded.chat, summary = u.summary + excluded.summary, image = u.image + excluded.image
  returning case p_kind when 'chat' then u.chat when 'summary' then u.summary else u.image end into v_n;
  if v_n > (case when p_kind = 'chat' then 30 else 10 end) then
    perform app_private.raise_error('ai_limit');
  end if;
end;
$$;

-- signature เดิม: เพิ่ม health 7 วันล่าสุด เฉพาะเมื่อผู้ใช้เปิดสวิตช์ และไม่ส่งโน้ต
create or replace function public.ai_context(p_user uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today  jsonb;
  v_stats  jsonb;
  v_quests jsonb;
  v_health jsonb;
begin
  if p_user is null then
    perform app_private.raise_error('unauthenticated');
  end if;
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  v_today := public.get_today();
  v_stats := public.get_stats('last7');
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', q.id, 'title', q.title, 'category', c.name, 'schedule', q.schedule,
      'goal_type', q.goal_type, 'goal_value', q.goal_value, 'coins', q.coins, 'active', q.active
    ) order by q.sort_order, q.created_at, q.id), '[]'::jsonb)
  into v_quests
  from public.quests q
  left join public.categories c on c.user_id = q.user_id and c.id = q.category_id
  where q.user_id = p_user and q.archived_at is null;

  if exists (select 1 from public.ai_prefs p where p.user_id = p_user and p.health) then
    select coalesce(jsonb_agg(to_jsonb(h) - 'user_id' - 'note' - 'updated_at' order by h.day), '[]'::jsonb)
    into v_health
    from public.health_logs h
    where h.user_id = p_user and h.day > (v_today ->> 'day')::date - 7 and h.day <= (v_today ->> 'day')::date;
  end if;
  return jsonb_build_object('today', v_today, 'stats', v_stats, 'quests', v_quests, 'health', v_health);
end;
$$;
