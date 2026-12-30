-- 0016_obsidian.sql — ให้สคริปต์ในเครื่องผู้ใช้อ่านรายงานของ Stella ไปเก็บใน Obsidian
-- token source='obsidian' อ่านได้เฉพาะ ai_reports ของเจ้าของ ไม่มีสิทธิ์เขียน

alter table public.ingest_tokens drop constraint if exists ingest_tokens_source_check;
alter table public.ingest_tokens add constraint ingest_tokens_source_check check (source in ('gmail', 'obsidian'));

-- signature เดิม: รับ source 'obsidian' เพิ่ม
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
  if p_source is null or p_source not in ('gmail', 'obsidian') then
    perform app_private.raise_error('invalid_input');
  end if;
  insert into public.ingest_tokens (user_id, source, token_hash)
  values (v_uid, p_source, sha256(convert_to(v_token, 'UTF8')))
  on conflict (user_id, source) do update
    set token_hash = excluded.token_hash, created_at = now(), last_used_at = null;
  return v_token;
end;
$$;

-- เรียกโดย Edge Function `export` เท่านั้น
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
      select r.day, r.summary, r.suggestions, r.created_at
      from public.ai_reports r
      where r.user_id = v_uid
      order by r.day desc
      limit 14
    ) x
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.export_reports(text) from public, anon, authenticated;
grant execute on function public.export_reports(text) to service_role;
