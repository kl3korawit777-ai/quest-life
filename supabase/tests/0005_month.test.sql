-- pgTAP: 0005_month (Phase 4)  รันด้วย `supabase test db`
begin;
select plan(35);

create schema if not exists tests;
create or replace function tests.as_user(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', p_uid::text, true);
  set local role authenticated;
end $$;
create or replace function tests.as_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{}', true);
  perform set_config('request.jwt.claim.sub', '', true);
  set local role anon;
end $$;
create or replace function tests.as_service() returns void language plpgsql as $$
begin reset role; end $$;
create or replace function tests.ua() returns uuid language sql as $$ select 'aaaaaaaa-0000-0000-0000-000000000001'::uuid $$;
create or replace function tests.ub() returns uuid language sql as $$ select 'bbbbbbbb-0000-0000-0000-000000000002'::uuid $$;
create or replace function tests.qa(n int) returns uuid language sql as $$ select ('a0000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;
create or replace function tests.rid(n int) returns uuid language sql as $$ select ('99999999-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;
create temp table _r (k text primary key, v jsonb);
create or replace function tests.j(p_k text) returns jsonb language sql as $$ select v from _r where k = p_k $$;
create or replace function tests.lq(p_k text, p_q uuid, p_val int, p_n int, p_at timestamptz)
returns void language plpgsql as $$
begin insert into _r values (p_k, app_private.log_quest_at(tests.ua(), p_q, p_val, tests.rid(p_n), null, null, p_at)); end $$;
create or replace function tests.dl(p_k text, p_log uuid, p_n int, p_at timestamptz)
returns void language plpgsql as $$
begin insert into _r values (p_k, app_private.delete_quest_log_at(tests.ua(), p_log, tests.rid(p_n), p_at)); end $$;
-- แถวของวัน d จากผล get_month ของผู้ใช้ปัจจุบัน
create or replace function tests.day(p_y int, p_m int, p_d date) returns jsonb language sql as $$
  select e from jsonb_array_elements(public.get_month(p_y, p_m)) e where e->>'date' = p_d::text $$;
grant usage on schema tests to authenticated, anon;
grant execute on all functions in schema tests to authenticated, anon;

insert into auth.users (id, email) values (tests.ua(), 'alice@example.com'), (tests.ub(), 'bob@example.com');
insert into public.categories (id, user_id, name, color) values
  ('c1000000-0000-0000-0000-000000000001', tests.ua(), 'ชีววิทยา', '#2E8C86');
insert into public.quests (id, user_id, title, goal_type, goal_value, schedule, coins, start_date) values
  (tests.qa(1), tests.ua(), 'ติ๊กทุกวัน', 'check',   1,  '{"kind":"daily"}', 10, '2025-01-01'),
  (tests.qa(2), tests.ua(), 'อ่าน 30',    'minutes', 30, '{"kind":"daily"}', 5,  '2025-01-01'),
  (tests.qa(3), tests.ua(), 'สัปดาห์ละ 2','count',   1,  '{"kind":"times_per_week","n":2}', 30, '2025-01-01'),
  (tests.qa(4), tests.ua(), 'ทุกวันจันทร์','check',  1,  '{"kind":"days","weekdays":[1]}', 4, '2025-01-01'),
  (tests.qa(5), tests.ua(), 'เลิกแล้ว',   'check',   1,  '{"kind":"daily"}', 1,  '2025-01-01');
-- archive: end_date ที่ตั้งไว้ล่วงหน้าคงอยู่ (least)
update public.quests set end_date = '2025-03-10', archived_at = now() where id = tests.qa(5);
insert into public.tasks (user_id, title, difficulty, coins, due_date, category_id) values
  (tests.ua(), 'งานมีหมวด', 'mid', 10, '2025-03-07', 'c1000000-0000-0000-0000-000000000001'),
  (tests.ua(), 'งานไม่มีหมวด', 'mid', 10, '2099-01-15', null);

-- =========================================================================
-- 1) ความยาวเดือน / ข้อผิดพลาด
-- =========================================================================
select tests.as_user(tests.ua());
select is(jsonb_array_length(public.get_month(2027, 2)), 28, 'ก.พ. ปีปกติ 28 วัน');
select is(jsonb_array_length(public.get_month(2028, 2)), 29, 'ก.พ. ปีอธิกสุรทิน 29 วัน');
select is(jsonb_array_length(public.get_month(2026, 11)), 30, 'พ.ย. 30 วัน');
select is(jsonb_array_length(public.get_month(2026, 12)), 31, 'ธ.ค. 31 วัน');
select throws_ok($$select public.get_month(2026, 0)$$, 'P0001', 'invalid_input', 'เดือน 0 → invalid_input');
select throws_ok($$select public.get_month(2026, 13)$$, 'P0001', 'invalid_input', 'เดือน 13 → invalid_input');
select throws_ok($$select public.get_month(1800, 5)$$, 'P0001', 'invalid_input', 'ปีนอกช่วง → invalid_input');

-- =========================================================================
-- 2) ข้อมูลเดือน มี.ค. 2025 (3 มี.ค. = จันทร์)
-- =========================================================================
select tests.as_service();
select tests.lq('a1', tests.qa(1), 1, 1, '2025-03-03 10:00+07');
select tests.lq('a2', tests.qa(2), 30, 2, '2025-03-03 11:00+07');
select tests.lq('a4', tests.qa(4), 1, 3, '2025-03-03 12:00+07');
select tests.lq('b1', tests.qa(1), 1, 4, '2025-03-04 10:00+07');
select tests.dl('b1d', (tests.j('b1')->>'log_id')::uuid, 5, '2025-03-05 10:00+07');
select tests.lq('w1', tests.qa(3), 1, 6, '2025-03-06 10:00+07');
select tests.lq('w2', tests.qa(3), 1, 7, '2025-03-07 10:00+07');
select tests.as_user(tests.ua());

select is(tests.day(2025, 3, '2025-03-03')->>'quests_total', '4', 'จ.: total = daily + days + archived ที่ยังไม่ถึง end_date');
select is(tests.day(2025, 3, '2025-03-03')->>'quests_completed', '3', 'จ.: completed 3');
select is(tests.day(2025, 3, '2025-03-03')->>'minutes_logged', '30', 'minutes_logged นับเฉพาะเควสนาที');
select is(tests.day(2025, 3, '2025-03-03')->>'coins_earned', '19', 'coins_earned = 10+5+4');
select is(tests.day(2025, 3, '2025-03-04')->>'quests_total', '3', 'อ.: ไม่มีเควสวันจันทร์');
select is(tests.day(2025, 3, '2025-03-04')->>'quests_completed', '0', 'ลบ log วันที่ 4 → ไม่มี completion');
select is(tests.day(2025, 3, '2025-03-04')->>'coins_earned', '0', 'reversal อยู่ในวันเดิม (4) สุทธิ 0');
select is(tests.day(2025, 3, '2025-03-05')->>'coins_earned', '0', 'reversal ไม่ย้าย coins ไปวันที่ลบ (5)');
select is(tests.day(2025, 3, '2025-03-07')->>'quests_completed', '1', 'weekly นับที่ completed_on (7)');
select is(tests.day(2025, 3, '2025-03-07')->>'coins_earned', '30', 'coins ของ weekly ลงวันที่ 7');
select is(tests.day(2025, 3, '2025-03-06')->>'quests_completed', '0', 'weekly วันที่ 6 ยังไม่ครบ');
select is(tests.day(2025, 3, '2025-03-07')->>'quests_total', '3', 'total ไม่นับ weekly');
select is(jsonb_array_length(tests.day(2025, 3, '2025-03-07')->'items'), 1, 'items 7 มี.ค. (ศุกร์): มีแต่งาน (daily/weekly ไม่แสดง)');
select is(tests.day(2025, 3, '2025-03-07')->'items'->0->>'color', '#2E8C86', 'สีงานตามหมวด');
select is(tests.day(2025, 3, '2025-03-07')->'items'->0->>'kind', 'task', 'งานมาก่อนเควส');
select is(tests.day(2025, 3, '2025-03-03')->'items'->0->>'done', 'true', 'เควสระบุวัน (จันทร์) ที่ทำแล้ว done = true');
select is(tests.day(2025, 3, '2025-03-10')->'items'->0->>'done', 'false', 'เควสระบุวันที่ไม่ได้ทำ done = false');
select is(jsonb_array_length(tests.day(2025, 3, '2025-03-04')->'items'), 0, 'วันอังคาร: เควสทุกวันไม่แสดงใน items');
select is(tests.day(2025, 3, '2025-03-10')->>'quests_total', '4', 'archive: วันที่ end_date ยังนับ');
select is(tests.day(2025, 3, '2025-03-11')->>'quests_total', '2', 'archive: หลัง end_date ไม่นับ');

-- วันอนาคต: งานยังขึ้น แต่เควสไม่ขึ้นใน items
select is(jsonb_array_length(tests.day(2099, 1, '2099-01-15')->'items'), 1, 'วันอนาคต: items มีแต่งาน');
select is(tests.day(2099, 1, '2099-01-15')->'items'->0->>'color', '#3F5965', 'งานไม่มีหมวดใช้สีเทา');
select ok((tests.day(2099, 1, '2099-01-15')->>'quests_total')::int >= 2, 'วันอนาคตยังมี quests_total');

-- =========================================================================
-- 3) ผู้ใช้อื่น / anon
-- =========================================================================
select tests.as_user(tests.ub());
select is(tests.day(2025, 3, '2025-03-07')->>'quests_total', '0', 'bob ไม่เห็นเควสของ alice');
select is(jsonb_array_length(tests.day(2025, 3, '2025-03-07')->'items'), 0, 'bob ไม่เห็นงานของ alice');
select is(tests.day(2025, 3, '2025-03-07')->>'coins_earned', '0', 'bob ไม่เห็น Coins ของ alice');
select tests.as_anon();
select throws_ok($$select public.get_month(2025, 3)$$, '42501', null, 'anon เรียกไม่ได้');
select tests.as_service();
select is((select count(*)::int from (select proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' group by proname having count(*) > 1) d), 0, 'ไม่มีฟังก์ชันชื่อซ้ำใน public');

select * from finish();
rollback;
