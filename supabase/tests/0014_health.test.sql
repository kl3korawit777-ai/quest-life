-- pgTAP: 0014_health (Phase 11.2)  รันด้วย `supabase test db`
begin;
select plan(13);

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
select tests.as_user(tests.ua());

select lives_ok($$insert into public.health_logs (day, steps, note) values (public.period_day(tests.ua(), now()), 9000, 'ลับ')$$, 'บันทึกได้');
select throws_ok($$insert into public.health_logs (day, stress) values ('2026-01-02', 101)$$, '23514', null, 'ความเครียดเกินช่วง');
select throws_ok($$insert into public.health_logs (day, energy) values ('2026-01-03', 0)$$, '23514', null, 'พลังงานต่ำกว่าช่วง');
select throws_ok($$insert into public.health_logs (user_id, day) values (tests.ub(), '2026-01-04')$$, '42501', null, 'ใส่ user_id เองไม่ได้');
select lives_ok($$update public.health_logs set steps = 9100$$, 'แก้ได้');

reset role;
set local role service_role;
select is((select public.ai_context(tests.ua()) -> 'health'), 'null'::jsonb, 'ปิดสวิตช์ = ไม่ส่งสุขภาพ');
select lives_ok($$select public.ai_take(tests.ua(), 'image') from generate_series(1, 10)$$, 'อ่านภาพ 10 ครั้ง');
select throws_ok($$select public.ai_take(tests.ua(), 'image')$$, 'P0001', 'ai_limit', 'ครั้งที่ 11');
reset role;

select tests.as_user(tests.ua());
select lives_ok($$insert into public.ai_prefs (health) values (true)$$, 'เปิดสวิตช์');
reset role;
set local role service_role;
select is((select jsonb_array_length(public.ai_context(tests.ua()) -> 'health')), 1, 'เปิดแล้วส่ง 1 วัน');
select ok((select not (public.ai_context(tests.ua()) -> 'health' -> 0) ? 'note'), 'ไม่ส่งโน้ต');
reset role;

select tests.as_user(tests.ub());
select is((select count(*)::int from public.health_logs), 0, 'ผู้ใช้อื่นไม่เห็น');
select lives_ok($$delete from public.health_logs$$, 'ลบได้เฉพาะของตัวเอง');

select * from finish();
rollback;
