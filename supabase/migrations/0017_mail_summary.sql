-- 0017_mail_summary.sql — Stella สรุปอีเมลของ 1 วัน แทนการแสดงรายการอีเมล
-- เก็บเนื้อความย่อ (≤ 600 ตัว, ตัดลิงก์/รหัสตั้งแต่ใน Edge Function ingest) และเก็บผลสรุปในรายงานรายวัน

alter table public.mail_items add column if not exists snippet text not null default '' check (char_length(snippet) <= 800);
alter table public.ai_reports add column if not exists mail_summary text not null default '' check (char_length(mail_summary) <= 4000);

-- signature เดิมทั้งสามฟังก์ชัน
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
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 50 then
    perform app_private.raise_error('invalid_input');
  end if;
  delete from public.mail_items m where m.user_id = v_uid;
  insert into public.mail_items (user_id, thread_id, sender, subject, sent_at, snippet)
  select v_uid, x.thread_id, left(coalesce(x.sender, ''), 200), left(coalesce(x.subject, ''), 300), x.sent_at, left(coalesce(x.body, ''), 600)
  from jsonb_to_recordset(p_items) as x(thread_id text, sender text, subject text, sent_at timestamptz, body text)
  where x.thread_id ~ '^[0-9a-fA-F]{1,32}$' and x.sent_at is not null
  on conflict (user_id, thread_id) do nothing;
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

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
    select coalesce(jsonb_agg(jsonb_build_object('from', m.sender, 'subject', m.subject, 'sent_at', m.sent_at, 'body', m.snippet) order by m.sent_at desc), '[]'::jsonb)
    into v_mail
    from public.mail_items m
    where m.user_id = p_user and m.sent_at > now() - interval '24 hours';
  end if;
  return jsonb_build_object('today', v_today, 'stats', v_stats, 'quests', v_quests, 'health', v_health, 'mail', v_mail);
end;
$$;

create or replace function public.export_reports(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
begin
  update public.ingest_tokens t set last_used_at = now()
  where t.source = 'obsidian' and t.token_hash = sha256(convert_to(coalesce(p_token, ''), 'UTF8'))
  returning t.user_id into v_uid;
  if v_uid is null then
    perform app_private.raise_error('unauthenticated');
  end if;
  return coalesce((
    select jsonb_agg(to_jsonb(x) order by x.day)
    from (
      select r.day,
        r.summary || case when r.mail_summary = '' then '' else E'\n\nสรุปอีเมล\n' || r.mail_summary end as summary,
        r.suggestions, r.created_at
      from public.ai_reports r
      where r.user_id = v_uid
      order by r.day desc
      limit 14
    ) x
  ), '[]'::jsonb);
end;
$$;
