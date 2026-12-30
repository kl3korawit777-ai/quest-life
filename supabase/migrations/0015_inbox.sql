-- 0015_inbox.sql  (Phase 11.3) — กล่องจดหมายหน้าแรก
-- สคริปต์ในบัญชี Google ของผู้ใช้ส่ง "ผู้ส่ง + หัวข้อ" เข้ามาด้วย token เฉพาะ (เก็บแบบ hash)
-- ไม่เก็บเนื้อหาอีเมล; รายการเก่ากว่า 7 วันถูกลบ

create table if not exists public.ingest_tokens (
  user_id      uuid not null references auth.users (id) on delete cascade,
  source       text not null check (source in ('gmail')),
  token_hash   bytea not null unique,
  created_at   timestamptz not null default now(),
  last_used_at timestamptz,
  primary key (user_id, source)
);

create table if not exists public.mail_items (
  user_id    uuid not null references auth.users (id) on delete cascade,
  thread_id  text not null check (thread_id ~ '^[0-9a-fA-F]{1,32}$'),
  sender     text not null check (char_length(sender) <= 200),
  subject    text not null check (char_length(subject) <= 300),
  sent_at    timestamptz not null,
  created_at timestamptz not null default now(),
  primary key (user_id, thread_id)
);

alter table public.ingest_tokens enable row level security;
alter table public.ingest_tokens force row level security;
alter table public.mail_items enable row level security;
alter table public.mail_items force row level security;

revoke all on public.ingest_tokens, public.mail_items from public, anon, authenticated;
-- client เห็นว่ามี token เมื่อไร แต่ไม่เห็น hash; ลบ = เพิกถอน
grant select (user_id, source, created_at, last_used_at), delete on public.ingest_tokens to authenticated;
grant select, delete on public.mail_items to authenticated;

drop policy if exists ingest_tokens_own on public.ingest_tokens;
create policy ingest_tokens_own on public.ingest_tokens for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists mail_items_own on public.mail_items;
create policy mail_items_own on public.mail_items for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- สร้าง token ใหม่ (แทนอันเก่า) คืนค่าจริงครั้งเดียว
create or replace function public.create_ingest_token(p_source text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if v_uid is null then
    perform app_private.raise_error('unauthenticated');
  end if;
  if p_source is null or p_source <> 'gmail' then
    perform app_private.raise_error('invalid_input');
  end if;
  insert into public.ingest_tokens (user_id, source, token_hash)
  values (v_uid, p_source, sha256(convert_to(v_token, 'UTF8')))
  on conflict (user_id, source) do update
    set token_hash = excluded.token_hash, created_at = now(), last_used_at = null;
  return v_token;
end;
$$;

-- เรียกโดย Edge Function `ingest` เท่านั้น: รายการชุดใหม่แทนชุดเดิมทั้งหมด (อ่านแล้ว = หายไป)
create or replace function public.ingest_mail(p_token text, p_items jsonb)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_n   int;
begin
  update public.ingest_tokens t set last_used_at = now()
  where t.source = 'gmail' and t.token_hash = sha256(convert_to(coalesce(p_token, ''), 'UTF8'))
  returning t.user_id into v_uid;
  if v_uid is null then
    perform app_private.raise_error('unauthenticated');
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 30 then
    perform app_private.raise_error('invalid_input');
  end if;
  delete from public.mail_items m where m.user_id = v_uid;
  insert into public.mail_items (user_id, thread_id, sender, subject, sent_at)
  select v_uid, x.thread_id, left(coalesce(x.sender, ''), 200), left(coalesce(x.subject, ''), 300), x.sent_at
  from jsonb_to_recordset(p_items) as x(thread_id text, sender text, subject text, sent_at timestamptz)
  where x.thread_id ~ '^[0-9a-fA-F]{1,32}$' and x.sent_at is not null
  on conflict (user_id, thread_id) do nothing;
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

revoke all on function public.create_ingest_token(text) from public, anon, authenticated;
revoke all on function public.ingest_mail(text, jsonb) from public, anon, authenticated;
grant execute on function public.create_ingest_token(text) to authenticated;
grant execute on function public.ingest_mail(text, jsonb) to service_role;

alter table public.ai_prefs add column if not exists mail boolean not null default false;
grant insert (mail) on public.ai_prefs to authenticated;
grant update (mail) on public.ai_prefs to authenticated;

select cron.schedule('mail-items-cleanup', '30 17 * * *',
  $job$ delete from public.mail_items where created_at < now() - interval '7 days' $job$);

-- signature เดิม: เพิ่ม mail (ผู้ส่ง + หัวข้อ) เฉพาะเมื่อเปิดสวิตช์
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
  v_mail   jsonb;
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
  if exists (select 1 from public.ai_prefs p where p.user_id = p_user and p.mail) then
    select coalesce(jsonb_agg(jsonb_build_object('from', m.sender, 'subject', m.subject, 'sent_at', m.sent_at) order by m.sent_at desc), '[]'::jsonb)
    into v_mail
    from public.mail_items m
    where m.user_id = p_user;
  end if;
  return jsonb_build_object('today', v_today, 'stats', v_stats, 'quests', v_quests, 'health', v_health, 'mail', v_mail);
end;
$$;
