-- pgTAP: 0017_mail_summary  รันด้วย `supabase test db`
begin;
select plan(3);
insert into auth.users (id, email) values ('aaaaaaaa-0000-0000-0000-000000000001', 'alice@example.com');
insert into public.ingest_tokens (user_id, source, token_hash) values ('aaaaaaaa-0000-0000-0000-000000000001', 'gmail', sha256(convert_to('t', 'UTF8')));
insert into public.ai_prefs (user_id, mail) values ('aaaaaaaa-0000-0000-0000-000000000001', true);

set local role service_role;
select is((select public.ingest_mail('t', jsonb_build_array(jsonb_build_object('thread_id', 'ab', 'sender', 's', 'subject', 'h', 'sent_at', now(), 'body', repeat('x', 900))))), 1, 'รับ body');
select is((select length(public.ai_context('aaaaaaaa-0000-0000-0000-000000000001') -> 'mail' -> 0 ->> 'body')), 600, 'ตัดเหลือ 600');
reset role;
select is((select mail_summary from public.ai_reports limit 1), null, 'ยังไม่มีรายงาน');
select * from finish();
rollback;
