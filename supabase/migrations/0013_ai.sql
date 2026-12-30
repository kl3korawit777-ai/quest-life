-- 0013_ai.sql  (Phase 11.1) — ผู้ช่วย AI: สรุปรายวัน, chat, เพดานการเรียกใช้
-- docs/backend.md §2.1 (ai_prefs, ai_reports, ai_usage), §5.7
-- client อ่านรายงานได้อย่างเดียว การเขียนทั้งหมดทำโดย Edge Function `ai` (service_role)

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

create table if not exists public.ai_prefs (
  user_id    uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  daily      boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.ai_reports (
  user_id     uuid not null references auth.users (id) on delete cascade,
  day         date not null,
  summary     text not null check (char_length(summary) between 1 and 4000),
  quest_order jsonb not null default '[]'::jsonb check (jsonb_typeof(quest_order) = 'array' and char_length(quest_order::text) <= 8000),
  suggestions jsonb not null default '[]'::jsonb check (jsonb_typeof(suggestions) = 'array' and char_length(suggestions::text) <= 8000),
  created_at  timestamptz not null default now(),
  primary key (user_id, day)
);

create table if not exists public.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day     date not null,
  chat    int not null default 0,
  summary int not null default 0,
  primary key (user_id, day)
);

drop trigger if exists ai_prefs_touch on public.ai_prefs;
create trigger ai_prefs_touch before update on public.ai_prefs
  for each row execute function app_private.touch_updated_at();

alter table public.ai_prefs enable row level security;
alter table public.ai_prefs force row level security;
alter table public.ai_reports enable row level security;
alter table public.ai_reports force row level security;
alter table public.ai_usage enable row level security;
alter table public.ai_usage force row level security;

revoke all on public.ai_prefs, public.ai_reports, public.ai_usage from public, anon, authenticated;
grant select on public.ai_prefs to authenticated;
grant insert (daily) on public.ai_prefs to authenticated;
grant update (daily) on public.ai_prefs to authenticated;
grant select on public.ai_reports to authenticated;
grant select on public.ai_prefs to service_role;
grant select, insert, update on public.ai_reports, public.ai_usage to service_role;

drop policy if exists ai_prefs_select_own on public.ai_prefs;
create policy ai_prefs_select_own on public.ai_prefs for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists ai_prefs_insert_own on public.ai_prefs;
create policy ai_prefs_insert_own on public.ai_prefs for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists ai_prefs_update_own on public.ai_prefs;
create policy ai_prefs_update_own on public.ai_prefs for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists ai_reports_select_own on public.ai_reports;
create policy ai_reports_select_own on public.ai_reports for select to authenticated
  using (user_id = (select auth.uid()));

-- ข้อมูลที่ส่งให้ AI: ใช้ get_today / get_stats เดิม (ไม่เขียนกติกา "ถึงรอบ" ซ้ำ)
-- ตั้ง claim ภายใน transaction เพื่อให้ auth.uid() เป็นผู้ใช้ที่ระบุ (เรียกได้เฉพาะ service_role)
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
  return jsonb_build_object('today', v_today, 'stats', v_stats, 'quests', v_quests);
end;
$$;

-- นับการเรียกใช้ต่อวัน (กันค่าใช้จ่ายบานปลาย): chat 30, สรุป 10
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
  if p_kind is null or p_kind not in ('chat', 'summary') then
    perform app_private.raise_error('invalid_input');
  end if;
  v_day := public.period_day(p_user, now());
  insert into public.ai_usage as u (user_id, day, chat, summary)
  values (p_user, v_day, (p_kind = 'chat')::int, (p_kind = 'summary')::int)
  on conflict (user_id, day) do update
    set chat = u.chat + excluded.chat, summary = u.summary + excluded.summary
  returning case when p_kind = 'chat' then u.chat else u.summary end into v_n;
  if v_n > (case when p_kind = 'chat' then 30 else 10 end) then
    perform app_private.raise_error('ai_limit');
  end if;
end;
$$;

-- secret ระหว่าง pg_cron กับ Edge Function: สร้างเองใน Vault ไม่มีค่าอยู่ใน repo
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'ai_cron_secret') then
    perform vault.create_secret(
      replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'ai_cron_secret');
  end if;
end;
$$;

create or replace function public.ai_cron_ok(p_secret text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from vault.decrypted_secrets s
                 where s.name = 'ai_cron_secret' and s.decrypted_secret = p_secret)
$$;

revoke all on function public.ai_context(uuid) from public, anon, authenticated;
revoke all on function public.ai_take(uuid, text) from public, anon, authenticated;
revoke all on function public.ai_cron_ok(text) from public, anon, authenticated;
grant execute on function public.ai_context(uuid) to service_role;
grant execute on function public.ai_take(uuid, text) to service_role;
grant execute on function public.ai_cron_ok(text) to service_role;

-- 05:00 UTC = 12:00 น. เวลาไทย (cron.schedule ชื่อซ้ำ = แทนที่งานเดิม)
select cron.schedule('ai-daily-summary', '0 5 * * *', $job$
  select net.http_post(
    url := 'https://cbkrgeinygjocywxmmjy.supabase.co/functions/v1/ai',
    headers := jsonb_build_object(
      'content-type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'ai_cron_secret')),
    body := '{"mode":"daily"}'::jsonb,
    timeout_milliseconds := 60000)
$job$);
