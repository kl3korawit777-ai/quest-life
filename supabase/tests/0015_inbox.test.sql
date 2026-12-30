-- pgTAP: 0015_inbox (Phase 11.3)  รันด้วย `supabase test db`
begin;
select plan(11);

create schema if not exists tests;
create or replace function tests.as_user(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', p_uid::text, true);
  set local role authenticated;
end $$;
create or replace function tests.ua() returns uuid language sql as $$ select 'aaaaaaaa-0000-0000-0000-000000000001'::uuid $$;
create or replace function tests.ub() returns uuid language sql as $$ select 'bbbbbbbb-0000-0000-0000-000000000002'::uuid $$;
grant usage on schema tests to authenticated, service_role;
grant execute on all functions in schema tests to authenticated, service_role;

insert into auth.users (id, email) values (tests.ua(), 'alice@example.com'), (tests.ub(), 'bob@example.com');
create temp table tok (t text);
grant all on tok to authenticated, service_role;

select tests.as_user(tests.ua());
select lives_ok($$insert into tok select public.create_ingest_token('gmail')$$, 'สร้าง token');
select throws_ok($$select token_hash from public.ingest_tokens$$, '42501', null, 'อ่าน hash ไม่ได้');
select throws_ok($$select public.ingest_mail('x', '[]')$$, '42501', null, 'client เรียก ingest_mail ไม่ได้');
reset role;

set local role service_role;
select throws_ok($$select public.ingest_mail('wrong', '[]')$$, 'P0001', 'unauthenticated', 'token ผิด');
select is((select public.ingest_mail((select t from tok), '[{"thread_id":"18f0a","sender":"a","subject":"s","sent_at":"2027-01-01T00:00:00Z"},{"thread_id":"../x","sent_at":"2027-01-01T00:00:00Z"}]')), 1, 'รับเฉพาะแถวที่ถูกต้อง');
select throws_ok($$select public.ingest_mail((select t from tok), '{}')$$, 'P0001', 'invalid_input', 'ไม่ใช่ array');
select is((select public.ai_context(tests.ua()) -> 'mail'), 'null'::jsonb, 'ปิดสวิตช์ = ไม่ส่งอีเมล');
reset role;

select tests.as_user(tests.ua());
select is((select count(*)::int from public.mail_items), 1, 'เจ้าของเห็น');
select tests.as_user(tests.ub());
select is((select count(*)::int from public.mail_items), 0, 'ผู้อื่นไม่เห็น');
select is((select count(*)::int from public.ingest_tokens), 0, 'ผู้อื่นไม่เห็น token');
select tests.as_user(tests.ua());
select lives_ok($$delete from public.ingest_tokens$$, 'เพิกถอนได้');

select * from finish();
rollback;
