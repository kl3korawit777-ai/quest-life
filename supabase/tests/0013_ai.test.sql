-- pgTAP: 0013_ai (Phase 11.1)  รันด้วย `supabase test db`
begin;
select plan(15);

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

set local role service_role;
select lives_ok($$insert into public.ai_reports (user_id, day, summary) values (tests.ua(), '2027-01-01', 'สรุป')$$, 'service_role เขียนรายงานได้');
select lives_ok($$select public.ai_context(tests.ua())$$, 'ai_context เรียกได้โดย service_role');
select is((select public.ai_context(tests.ua()) -> 'quests'), '[]'::jsonb, 'ยังไม่มีเควส');
select lives_ok($$select public.ai_take(tests.ua(), 'summary') from generate_series(1, 10)$$, 'สรุป 10 ครั้งได้');
select throws_ok($$select public.ai_take(tests.ua(), 'summary')$$, 'P0001', 'ai_limit', 'ครั้งที่ 11 ถูกปฏิเสธ');
select is(public.ai_cron_ok('wrong'), false, 'secret ผิด');
select is(public.ai_cron_ok(null), false, 'secret ว่าง');
reset role;

select tests.as_user(tests.ua());
select is((select count(*)::int from public.ai_reports), 1, 'เจ้าของอ่านรายงานตัวเองได้');
select throws_ok($$insert into public.ai_reports (user_id, day, summary) values (tests.ua(), '2027-01-02', 'x')$$, '42501', null, 'client เขียนรายงานเองไม่ได้');
select throws_ok($$select public.ai_context(tests.ub())$$, '42501', null, 'client เรียก ai_context ไม่ได้');
select throws_ok($$select public.ai_take(tests.ua(), 'chat')$$, '42501', null, 'client เรียก ai_take ไม่ได้');
select throws_ok($$select public.ai_cron_ok('x')$$, '42501', null, 'client เรียก ai_cron_ok ไม่ได้');
select lives_ok($$insert into public.ai_prefs (daily) values (true)$$, 'ตั้งค่าของตัวเองได้');

select tests.as_user(tests.ub());
select is((select count(*)::int from public.ai_reports), 0, 'ผู้ใช้อื่นไม่เห็นรายงาน');
select is((select count(*)::int from public.ai_prefs), 0, 'ผู้ใช้อื่นไม่เห็นตั้งค่า');

select * from finish();
rollback;
