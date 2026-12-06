-- pgTAP: 0003_quests (Phase 2)  รันด้วย `supabase test db`
begin;
select plan(125);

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
begin
  reset role;
end $$;

-- id ช่วยเขียนให้สั้น
create or replace function tests.ua() returns uuid language sql as $$ select 'aaaaaaaa-0000-0000-0000-000000000001'::uuid $$;
create or replace function tests.ub() returns uuid language sql as $$ select 'bbbbbbbb-0000-0000-0000-000000000002'::uuid $$;
create or replace function tests.uc() returns uuid language sql as $$ select 'cccccccc-0000-0000-0000-000000000003'::uuid $$;
create or replace function tests.ud() returns uuid language sql as $$ select 'dddddddd-0000-0000-0000-000000000004'::uuid $$;
create or replace function tests.qa(n int) returns uuid language sql as $$ select ('a0000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;
create or replace function tests.rid(n int) returns uuid language sql as $$ select ('99999999-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;

create temp table _r (k text primary key, v jsonb);
create or replace function tests.j(p_k text) returns jsonb language sql as $$ select v from _r where k = p_k $$;
-- เรียก _at แล้วเก็บผลไว้ใน _r
create or replace function tests.lq(p_k text, p_uid uuid, p_q uuid, p_val int, p_n int, p_at timestamptz, p_d date default null)
returns void language plpgsql as $$
begin insert into _r values (p_k, app_private.log_quest_at(p_uid, p_q, p_val, tests.rid(p_n), p_d, null, p_at)); end $$;
create or replace function tests.dl(p_k text, p_uid uuid, p_log uuid, p_n int, p_at timestamptz)
returns void language plpgsql as $$
begin insert into _r values (p_k, app_private.delete_quest_log_at(p_uid, p_log, tests.rid(p_n), p_at)); end $$;
create or replace function tests.st(p_k text, p_uid uuid, p_q uuid, p_n int, p_at timestamptz)
returns void language plpgsql as $$
begin insert into _r values (p_k, app_private.start_timer_at(p_uid, p_q, tests.rid(p_n), p_at)); end $$;
create or replace function tests.sp(p_k text, p_uid uuid, p_n int, p_at timestamptz, p_confirm boolean default false, p_ovr int default null)
returns void language plpgsql as $$
begin insert into _r values (p_k, app_private.stop_timer_at(p_uid, tests.rid(p_n), p_confirm, p_ovr, p_at)); end $$;

grant usage on schema tests to authenticated, anon;
grant execute on all functions in schema tests to authenticated, anon;

insert into auth.users (id, email) values
  (tests.ua(), 'alice@example.com'), (tests.ub(), 'bob@example.com'),
  (tests.uc(), 'carol@example.com'), (tests.ud(), 'dave@example.com');
update public.profiles set settings = settings || '{"refund_on_untick":false}'::jsonb where user_id = tests.ud();

-- เควสตั้งต้น (เจ้าของตาราง ข้าม RLS) start_date 1 พ.ย.
insert into public.quests (id, user_id, title, goal_type, goal_value, schedule, coins, start_date) values
  (tests.qa(1),  tests.ua(), 'ติ๊กทุกวัน',      'check',   1,  '{"kind":"daily"}', 10, '2026-11-01'),
  (tests.qa(2),  tests.ua(), 'นับ 3',           'count',   3,  '{"kind":"daily"}', 6,  '2026-11-01'),
  (tests.qa(3),  tests.ua(), 'อ่าน 60 นาที',    'minutes', 60, '{"kind":"daily"}', 20, '2026-11-01'),
  (tests.qa(4),  tests.ua(), 'จ พุธ ศุกร์',     'check',   1,  '{"kind":"days","weekdays":[1,3,5]}', 4, '2026-11-01'),
  (tests.qa(6),  tests.ua(), 'อ่านวันจันทร์',   'minutes', 30, '{"kind":"days","weekdays":[1]}', 7, '2026-11-01'),
  (tests.qa(7),  tests.ua(), 'ซ่อนทีหลัง',      'count',   1,  '{"kind":"daily"}', 3,  '2026-11-01'),
  (tests.qa(8),  tests.ua(), 'ข้ามเที่ยงคืน',   'minutes', 30, '{"kind":"daily"}', 5,  '2026-11-01'),
  (tests.qa(9),  tests.ua(), 'อ่านยาว',         'minutes', 600,'{"kind":"daily"}', 9,  '2026-11-01'),
  (tests.qa(11), tests.ua(), 'ซ่อนหลังทำ',      'count',   1,  '{"kind":"daily"}', 2,  '2026-11-01'),
  (tests.qa(12), tests.ua(), 'แก้วันได้',        'count',   1,  '{"kind":"days","weekdays":[1]}', 1, '2026-11-01');
insert into public.quests (id, user_id, title, goal_type, goal_value, schedule, coins, start_date) values
  ('b0000000-0000-0000-0000-000000000001', tests.ub(), 'ของ bob', 'check', 1, '{"kind":"daily"}', 10, '2026-11-01'),
  ('c0000000-0000-0000-0000-000000000001', tests.uc(), 'สัปดาห์ละ 3 วัน', 'count', 2, '{"kind":"times_per_week","n":3}', 30, '2026-11-01'),
  ('d0000000-0000-0000-0000-000000000001', tests.ud(), 'ไม่คืน', 'check', 1, '{"kind":"daily"}', 10, '2026-11-01');

-- =========================================================================
-- 1) is_valid_schedule / is_due_on  (14 + 7)
-- =========================================================================
select ok(public.is_valid_schedule('{"kind":"daily"}'), 'daily ผ่าน');
select ok(public.is_valid_schedule('{"kind":"days","weekdays":[0,3]}'), 'days ผ่าน');
select ok(public.is_valid_schedule('{"kind":"times_per_week","n":3}'), 'times_per_week ผ่าน');
select ok(not public.is_valid_schedule('{}'), '{} ไม่ผ่าน');
select ok(not public.is_valid_schedule('{"kind":"monthly"}'), 'kind แปลกไม่ผ่าน');
select ok(not public.is_valid_schedule('{"kind":"daily","x":1}'), 'daily มีคีย์เกินไม่ผ่าน');
select ok(not public.is_valid_schedule('{"kind":"days","weekdays":[]}'), 'weekdays ว่างไม่ผ่าน');
select ok(not public.is_valid_schedule('{"kind":"days","weekdays":[1,1]}'), 'weekdays ซ้ำไม่ผ่าน');
select ok(not public.is_valid_schedule('{"kind":"days","weekdays":[7]}'), 'weekday 7 ไม่ผ่าน');
select ok(not public.is_valid_schedule('{"kind":"days","weekdays":["1"]}'), 'weekday เป็นสตริงไม่ผ่าน (ไม่ throw)');
select ok(not public.is_valid_schedule('{"kind":"times_per_week","n":0}'), 'n = 0 ไม่ผ่าน');
select ok(not public.is_valid_schedule('{"kind":"times_per_week","n":8}'), 'n = 8 ไม่ผ่าน');
select ok(not public.is_valid_schedule('{"kind":"times_per_week","n":1.5}'), 'n ไม่ใช่จำนวนเต็มไม่ผ่าน');
select ok(not public.is_valid_schedule(null), 'null ไม่ผ่าน');
select ok(public.is_due_on('{"kind":"daily"}', '2026-12-01', null, '2026-12-07'), 'daily ในช่วง = ถึงรอบ');
select ok(not public.is_due_on('{"kind":"daily"}', '2026-12-01', null, '2026-11-30'), 'ก่อน start ไม่ถึงรอบ');
select ok(not public.is_due_on('{"kind":"daily"}', '2026-12-01', '2026-12-05', '2026-12-06'), 'หลัง end ไม่ถึงรอบ');
select ok(public.is_due_on('{"kind":"days","weekdays":[1,3,5]}', '2026-11-01', null, '2026-12-07'), 'days: จันทร์ถึงรอบ');
select ok(not public.is_due_on('{"kind":"days","weekdays":[1,3,5]}', '2026-11-01', null, '2026-12-08'), 'days: อังคารไม่ถึงรอบ');
select ok(public.is_due_on('{"kind":"days","weekdays":[0]}', '2026-11-01', null, '2026-12-06'), 'days: อาทิตย์ = 0');
select ok(public.is_due_on('{"kind":"times_per_week","n":3}', '2026-11-01', null, '2026-12-09'), 'times_per_week ถึงรอบทุกวัน');

-- =========================================================================
-- 2) constraint ของตาราง
-- =========================================================================
select throws_ok($$insert into public.quests (user_id, title, goal_type, goal_value, schedule, coins)
  values (tests.ua(), 'x', 'check', 2, '{"kind":"daily"}', 1)$$, '23514', null, 'check quest ต้อง goal_value = 1');
select throws_ok($$insert into public.quests (user_id, title, goal_type, goal_value, schedule, coins)
  values (tests.ua(), 'x', 'count', 1, '{"kind":"hourly"}', 1)$$, '23514', null, 'schedule ผิดรูปถูกปฏิเสธ');
select throws_ok($$insert into public.quests (user_id, title, goal_type, goal_value, schedule, coins, start_date, end_date)
  values (tests.ua(), 'x', 'count', 1, '{"kind":"daily"}', 1, '2026-12-05', '2026-12-01')$$, '23514', null, 'end_date < start_date − 1 ถูกปฏิเสธ');

-- =========================================================================
-- 3) check quest: ขึ้น / ลง / ขึ้นใหม่ + idempotency
-- =========================================================================
select tests.lq('l1', tests.ua(), tests.qa(1), 1, 1, '2026-12-07 10:00+07');
select is(tests.j('l1')->>'coins_delta', '10', 'tick ครบเป้าได้ Coins');
select is(tests.j('l1')->>'completion_change', 'awarded', 'completion_change = awarded');
select is(tests.j('l1')->>'balance', '10', 'balance = 10');
select throws_ok($$select tests.lq('x', tests.ua(), tests.qa(1), 1, 2, '2026-12-07 10:01+07')$$, 'P0001', 'already_completed', 'tick ซ้ำ → already_completed');
select is((app_private.log_quest_at(tests.ua(), tests.qa(1), 1, tests.rid(1), null, null, '2026-12-07 10:02+07'))->>'replayed', 'true', 'replay คืน replayed = true');
select is((select count(*)::int from public.quest_logs where quest_id = tests.qa(1)), 1, 'replay ไม่เพิ่ม log');
select throws_ok($$select app_private.log_quest_at(tests.ua(), tests.qa(1), -1, tests.rid(1), null, null, now())$$, 'P0001', 'invalid_input', 'request_id เดิม args ต่าง → invalid_input');
select tests.lq('l2', tests.ua(), tests.qa(1), -1, 3, '2026-12-07 10:05+07');
select is(tests.j('l2')->>'coins_delta', '-10', 'ยกเลิกคืน Coins');
select is(tests.j('l2')->>'completion_change', 'reversed', 'completion_change = reversed');
select is(tests.j('l2')->>'balance', '0', 'balance กลับเป็น 0');
select throws_ok($$select tests.lq('x', tests.ua(), tests.qa(1), -1, 4, '2026-12-07 10:06+07')$$, 'P0001', 'not_completed', 'ยกเลิกซ้ำ → not_completed');
select tests.lq('l3', tests.ua(), tests.qa(1), 1, 5, '2026-12-07 10:10+07');
select is(tests.j('l3')->>'coins_delta', '10', 'ขึ้นใหม่ได้ Coins อีกครั้ง');
select is((select count(*)::int from public.quest_completions where quest_id = tests.qa(1)), 1, 'มี completion 1 แถว');
select throws_ok($$select tests.dl('x', tests.ua(), (tests.j('l2')->>'log_id')::uuid, 6, '2026-12-07 11:00+07')$$,
  'P0001', 'invalid_input', 'ลบ −1 แล้วผลรวมเป็น 2 → invalid_input');
select tests.dl('d1', tests.ua(), (tests.j('l1')->>'log_id')::uuid, 7, '2026-12-07 11:01+07');
select is(tests.j('d1')->>'coins_delta', '-10', 'ลบ log จนไม่ถึงเป้า → Coins คืน');

-- =========================================================================
-- 4) count quest + ขอบเขต
-- =========================================================================
select tests.lq('a', tests.ua(), tests.qa(2), 1, 10, '2026-12-07 10:00+07');
select tests.lq('b', tests.ua(), tests.qa(2), 1, 11, '2026-12-07 10:01+07');
select is(tests.j('b')->>'completed', 'false', 'นับ 2/3 ยังไม่ครบ');
select tests.lq('c', tests.ua(), tests.qa(2), 1, 12, '2026-12-07 10:02+07');
select is(tests.j('c')->>'coins_delta', '6', 'นับครบ 3 ได้ Coins');
select throws_ok($$select tests.lq('x', tests.ua(), tests.qa(2), -5, 13, '2026-12-07 10:03+07')$$, 'P0001', 'invalid_input', 'ผลรวมติดลบ → invalid_input');
select throws_ok($$select tests.lq('x', tests.ua(), tests.qa(2), 1441, 14, '2026-12-07 10:03+07')$$, 'P0001', 'invalid_input', 'value > 1440 → invalid_input');
select throws_ok($$select tests.lq('x', tests.ua(), tests.qa(2), 0, 15, '2026-12-07 10:03+07')$$, 'P0001', 'invalid_input', 'value = 0 → invalid_input');
select tests.lq('d', tests.ua(), tests.qa(2), -1, 16, '2026-12-07 10:04+07');
select is(tests.j('d')->>'coins_delta', '-6', 'ลดจนต่ำกว่าเป้า → คืน Coins');
select tests.lq('e', tests.ua(), tests.qa(2), 1, 17, '2026-12-07 10:05+07');
select is(tests.j('e')->>'coins_delta', '6', 'กลับถึงเป้า → ได้ใหม่');
select tests.lq('f', tests.ua(), tests.qa(2), 2, 18, '2026-12-07 10:06+07');
select is(tests.j('f')->>'completion_change', 'none', 'เกินเป้าไม่ได้ซ้ำ');
select tests.dl('df', tests.ua(), (tests.j('f')->>'log_id')::uuid, 19, '2026-12-07 10:07+07');
select is(tests.j('df')->>'completion_change', 'none', 'ลบแล้วยังถึงเป้า → คง completion');
select tests.dl('de', tests.ua(), (tests.j('e')->>'log_id')::uuid, 20, '2026-12-07 10:08+07');
select is(tests.j('de')->>'coins_delta', '-6', 'ลบจนไม่ถึงเป้า → คืน Coins');

select throws_ok($$select tests.lq('x', tests.ua(), tests.qa(2), 1, 21, '2026-12-07 10:00+07', '2026-12-08')$$, 'P0001', 'invalid_input', 'log_date อนาคต → invalid_input');
select throws_ok($$select tests.lq('x', tests.ua(), tests.qa(2), 1, 22, '2026-12-07 10:00+07', '2026-11-29')$$, 'P0001', 'invalid_input', 'ย้อนเกิน 7 วัน → invalid_input');
select tests.lq('old', tests.ua(), tests.qa(2), 1, 23, '2026-12-07 10:00+07', '2026-11-30');
select is(tests.j('old')->>'day_total', '1', 'ย้อนหลัง 7 วันพอดีทำได้');

-- =========================================================================
-- 5) not_due / quest_inactive / not_found
-- =========================================================================
select throws_ok($$select tests.lq('x', tests.ua(), tests.qa(4), 1, 24, '2026-12-08 10:00+07')$$, 'P0001', 'not_due', 'วันที่ไม่ถึงรอบ → not_due');
select tests.lq('mon', tests.ua(), tests.qa(4), 1, 25, '2026-12-07 10:00+07');
select is(tests.j('mon')->>'coins_delta', '4', 'วันที่ถึงรอบ ได้ Coins');
update public.quests set active = false where id = tests.qa(7);
select throws_ok($$select tests.lq('x', tests.ua(), tests.qa(7), 1, 26, '2026-12-07 10:00+07')$$, 'P0001', 'quest_inactive', 'active = false → quest_inactive');
update public.quests set active = true where id = tests.qa(7);
select throws_ok($$select tests.lq('x', tests.ua(), 'b0000000-0000-0000-0000-000000000001', 1, 27, '2026-12-07 10:00+07')$$, 'P0001', 'not_found', 'เควสของคนอื่น → not_found');
select throws_ok($$select app_private.log_quest_at(null, tests.qa(1), 1, tests.rid(28), null, null, now())$$, 'P0001', 'unauthenticated', 'ไม่มี uid → unauthenticated');

-- =========================================================================
-- 6) timer
-- =========================================================================
select throws_ok($$select tests.st('x', tests.ua(), tests.qa(1), 30, '2026-12-07 09:00+07')$$, 'P0001', 'invalid_input', 'จับเวลาเควสที่ไม่ใช่ minutes → invalid_input');
select tests.st('t1', tests.ua(), tests.qa(3), 31, '2026-12-07 09:00+07');
select is(tests.j('t1')->>'ok', 'true', 'start_timer สำเร็จ');
select throws_ok($$select tests.st('x', tests.ua(), tests.qa(3), 32, '2026-12-07 09:01+07')$$, 'P0001', 'timer_already_running', 'start ซ้ำ → timer_already_running');
select tests.sp('s1', tests.ua(), 33, '2026-12-07 09:45+07');
select is(tests.j('s1')->>'minutes', '45', 'stop_timer 45 นาที');
select is(tests.j('s1')->>'coins_delta', '0', 'ยังไม่ถึงเป้า ไม่ได้ Coins');
select is((select source from public.quest_logs where id = (tests.j('s1')->>'log_id')::uuid), 'timer', 'log จาก timer');
select tests.lq('m15', tests.ua(), tests.qa(3), 15, 34, '2026-12-07 10:00+07');
select is(tests.j('m15')->>'coins_delta', '20', 'timer 45 + manual 15 = 60 ครบเป้า');
select throws_ok($$select tests.sp('x', tests.ua(), 35, '2026-12-07 10:01+07')$$, 'P0001', 'no_active_timer', 'stop ตอนไม่มี timer → no_active_timer');
select throws_ok($$select app_private.cancel_timer_at(tests.ua(), tests.rid(36), now())$$, 'P0001', 'no_active_timer', 'cancel ตอนไม่มี timer → no_active_timer');
select tests.st('t2', tests.ua(), tests.qa(3), 37, '2026-12-07 10:30+07');
select is((app_private.cancel_timer_at(tests.ua(), tests.rid(38), '2026-12-07 10:31+07'))->>'ok', 'true', 'cancel_timer สำเร็จ');
select is((select count(*)::int from public.active_timers where user_id = tests.ua()), 0, 'ไม่มี timer ค้าง');

-- ข้าม day_start: เริ่ม 03:50 หยุด 04:20 → ลงวันก่อนหน้า
select tests.st('t3', tests.ua(), tests.qa(8), 39, '2026-12-07 03:50+07');
select tests.sp('s3', tests.ua(), 40, '2026-12-07 04:20+07');
select is((select log_date from public.quest_logs where id = (tests.j('s3')->>'log_id')::uuid), date '2026-12-06', '30 นาทีข้าม 04:00 ลงวันก่อนหน้า');
select is((select completed_on from public.quest_completions where quest_id = tests.qa(8)), date '2026-12-06', 'completion ลงวันที่เริ่ม');
-- override 0 → ทิ้ง
select tests.st('t4', tests.ua(), tests.qa(8), 41, '2026-12-07 11:00+07');
select tests.sp('s4', tests.ua(), 42, '2026-12-07 11:10+07', false, 0);
select is(tests.j('s4')->>'log_id', null, 'override 0 → ไม่สร้าง log');

-- > 6 ชม.
select tests.st('t5', tests.ua(), tests.qa(9), 43, '2026-12-07 10:00+07');
select throws_ok($$select tests.sp('x', tests.ua(), 44, '2026-12-07 20:00+07')$$, 'P0001', 'timer_needs_confirm', '> 6 ชม. ไม่ยืนยัน → timer_needs_confirm');
select tests.sp('s5', tests.ua(), 45, '2026-12-07 20:00+07', true);
select is(tests.j('s5')->>'minutes', '600', 'ยืนยันบันทึกเต็ม 600 นาที');
select is(tests.j('s5')->>'coins_delta', '9', '600 นาทีครบเป้า ได้ Coins');
-- > 24 ชม.
select tests.st('t6', tests.ua(), tests.qa(9), 46, '2026-12-07 10:00+07');
select throws_ok($$select tests.sp('x', tests.ua(), 47, '2026-12-09 10:00+07', true)$$, 'P0001', 'invalid_input', '> 1440 นาที ยืนยันก็ไม่ได้ → invalid_input');
select throws_ok($$select tests.sp('x', tests.ua(), 48, '2026-12-09 10:00+07', false, 1500)$$, 'P0001', 'invalid_input', 'override > 1440 → invalid_input');
select tests.sp('s6', tests.ua(), 49, '2026-12-09 10:00+07', false, 100);
select is(tests.j('s6')->>'minutes', '100', 'override ≤ 1440 บันทึกตามที่แก้');
-- วันที่ไม่ถึงรอบ: มี log แต่ไม่มี completion
select tests.st('t7', tests.ua(), tests.qa(6), 50, '2026-12-08 10:00+07');
select tests.sp('s7', tests.ua(), 51, '2026-12-08 10:40+07');
select is(tests.j('s7')->>'minutes', '40', 'timer วันที่ไม่ถึงรอบ: มี log 40 นาที');
select is(tests.j('s7')->>'coins_delta', '0', 'วันที่ไม่ถึงรอบ ไม่ได้ Coins');
select is((select count(*)::int from public.quest_completions where quest_id = tests.qa(6)), 0, 'วันที่ไม่ถึงรอบ ไม่มี completion');

-- =========================================================================
-- 7) สิทธิ์และ trigger ของ quests
-- =========================================================================
select tests.as_user(tests.ua());
select throws_ok($$insert into public.quest_logs (quest_id, log_date, value, source) values (tests.qa(1), current_date, 1, 'manual')$$, '42501', null, 'client insert quest_logs ไม่ได้');
select throws_ok($$insert into public.quest_completions (quest_id, period_key, completed_on) values (tests.qa(1), 'x', current_date)$$, '42501', null, 'client insert quest_completions ไม่ได้');
select throws_ok($$insert into public.active_timers (quest_id) values (tests.qa(3))$$, '42501', null, 'client insert active_timers ไม่ได้');
select throws_ok($$update public.quests set goal_type = 'count' where id = tests.qa(1)$$, '42501', null, 'client แก้ goal_type ไม่ได้');
select throws_ok($$update public.quests set schedule = '{"kind":"daily"}' where id = tests.qa(12)$$, 'P0001', 'invalid_input', 'เปลี่ยน schedule.kind ไม่ได้');
select lives_ok($$update public.quests set schedule = '{"kind":"days","weekdays":[2,4]}' where id = tests.qa(12)$$, 'แก้ weekdays ได้');

-- =========================================================================
-- 8) refund_on_untick = false (dave)
-- =========================================================================
select tests.as_service();
select tests.lq('r1', tests.ud(), 'd0000000-0000-0000-0000-000000000001', 1, 60, '2026-12-07 10:00+07');
select is(tests.j('r1')->>'balance', '10', 'refund=false: ได้ Coins ตามปกติ');
select tests.lq('r2', tests.ud(), 'd0000000-0000-0000-0000-000000000001', -1, 61, '2026-12-07 10:01+07');
select is(tests.j('r2')->>'coins_delta', '0', 'refund=false: ยกเลิกไม่คืน Coins');
select tests.lq('r3', tests.ud(), 'd0000000-0000-0000-0000-000000000001', 1, 62, '2026-12-07 10:02+07');
select is(tests.j('r3')->>'coins_delta', '0', 'refund=false: ติ๊กใหม่ไม่ได้ซ้ำ');
select is((select count(*)::int from public.ledger where user_id = tests.ud() and coins_delta > 0), 1, 'refund=false: มี award เดียว');
select is((select count(*)::int from public.quest_completions where user_id = tests.ud()), 1, 'refund=false: completion สอดคล้องกับ log');

-- =========================================================================
-- 9) weekly times_per_week n=3, เป้า 2/วัน (carol) สัปดาห์ 2026-W50
-- =========================================================================
select tests.lq('w1', tests.uc(), 'c0000000-0000-0000-0000-000000000001', 2, 70, '2026-12-07 10:00+07');
select tests.lq('w2', tests.uc(), 'c0000000-0000-0000-0000-000000000001', 1, 71, '2026-12-08 10:00+07');
select tests.lq('w3', tests.uc(), 'c0000000-0000-0000-0000-000000000001', 1, 72, '2026-12-08 10:05+07');
select is(tests.j('w3')->>'completed', 'false', 'weekly: ผ่าน 2 วัน ยังไม่ครบ');
select tests.lq('w4', tests.uc(), 'c0000000-0000-0000-0000-000000000001', 2, 73, '2026-12-10 10:00+07');
select is(tests.j('w4')->>'coins_delta', '30', 'weekly: วันที่ 3 ได้ Coins');
select is((select completed_on from public.quest_completions where user_id = tests.uc()), date '2026-12-10', 'completed_on = วันที่ข้ามเส้น');
select tests.lq('w5', tests.uc(), 'c0000000-0000-0000-0000-000000000001', 2, 74, '2026-12-11 10:00+07');
select is(tests.j('w5')->>'coins_delta', '0', 'weekly: วันที่ 4 ไม่ได้เพิ่ม');
select tests.dl('w4d', tests.uc(), (tests.j('w4')->>'log_id')::uuid, 75, '2026-12-11 11:00+07');
select is(tests.j('w4d')->>'completion_change', 'none', 'weekly: ลบวันพฤหัสแล้วยังเหลือ 3 วัน คง completion');
select tests.dl('w5d', tests.uc(), (tests.j('w5')->>'log_id')::uuid, 76, '2026-12-11 11:01+07');
select is(tests.j('w5d')->>'coins_delta', '-30', 'weekly: เหลือ 2 วัน → คืน Coins');
select tests.lq('w6', tests.uc(), 'c0000000-0000-0000-0000-000000000001', 2, 77, '2026-12-12 10:00+07');
select is(tests.j('w6')->>'coins_delta', '30', 'weekly: กลับถึง 3 วัน ได้ใหม่');

-- =========================================================================
-- 10) archive
-- =========================================================================
select tests.as_user(tests.ua());
update public.quests set archived_at = now() where id = tests.qa(7);
select is((select end_date from public.quests where id = tests.qa(7)), public.period_day(tests.ua(), now()) - 1,
          'archive เควสที่ยังไม่ทำวันนี้ → end_date = เมื่อวาน');
select tests.as_service();
select tests.lq('today', tests.ua(), tests.qa(11), 1, 80, now());
select tests.as_user(tests.ua());
update public.quests set archived_at = now() where id = tests.qa(11);
select is((select end_date from public.quests where id = tests.qa(11)), public.period_day(tests.ua(), now()),
          'archive เควสที่มี log วันนี้ → end_date = วันนี้');
select is((select count(*)::int from jsonb_array_elements((public.get_today(now()))->'quests') e where e->>'id' = tests.qa(7)::text), 0,
          'get_today ไม่นับเควสที่ archive');
select ok(not public.is_due_on((select schedule from public.quests where id = tests.qa(7)),
          (select start_date from public.quests where id = tests.qa(7)),
          (select end_date from public.quests where id = tests.qa(7)), public.period_day(tests.ua(), now())),
          'is_due_on ของวันหลัง end_date เป็นเท็จ');

-- =========================================================================
-- 11) get_today v2
-- =========================================================================
select tests.as_service();
select tests.st('tg', tests.ua(), tests.qa(3), 90, '2026-12-07 20:00+07');
select tests.as_user(tests.ua());
create temp table _g as select public.get_today('2026-12-07 21:00+07') as j;
grant select on _g to authenticated;
select is((select j->>'day' from _g), '2026-12-07', 'get_today.day');
select is((select jsonb_array_length(j->'quests') from _g), 7, 'เควสที่ถึงรอบวันจันทร์ 7 ตัว (ไม่รวม archive)');
select is((select e->>'progress' from _g, jsonb_array_elements(j->'quests') e where e->>'id' = tests.qa(2)::text), '2', 'progress ของเควสนับ');
select is((select jsonb_array_length(e->'today_logs') from _g, jsonb_array_elements(j->'quests') e where e->>'id' = tests.qa(2)::text), 4, 'today_logs ครบ 4 รายการ');
select is((select e->>'completed' from _g, jsonb_array_elements(j->'quests') e where e->>'id' = tests.qa(3)::text), 'true', 'เควสนาทีที่ครบเป้า completed');
select is((select j->'timer'->>'quest_id' from _g), tests.qa(3)::text, 'timer ที่เดินอยู่แสดงใน get_today');
select is((select count(*)::int from jsonb_array_elements((public.get_today('2026-12-08 12:00+07'))->'quests') e where e->>'id' = tests.qa(4)::text), 0, 'เควสที่ไม่ถึงรอบวันอังคารไม่แสดง');
select tests.as_user(tests.uc());
create temp table _gc as select public.get_today('2026-12-12 15:00+07') as j;
grant select on _gc to authenticated;
select is((select e->>'week_days_done' from _gc, jsonb_array_elements(j->'quests') e limit 1), '3', 'weekly: week_days_done');
select is((select e->>'week_target' from _gc, jsonb_array_elements(j->'quests') e limit 1), '3', 'weekly: week_target');

-- =========================================================================
-- 12) RLS สองผู้ใช้ / anon
-- =========================================================================
select tests.as_user(tests.ub());
select is((select count(*)::int from public.quests where user_id <> tests.ub()), 0, 'bob ไม่เห็นเควสของคนอื่น');
select is((select count(*)::int from public.quest_logs), 0, 'bob ไม่เห็น log ของคนอื่น');
select is((select count(*)::int from public.quest_completions), 0, 'bob ไม่เห็น completion ของคนอื่น');
select throws_ok($$select public.log_quest(tests.qa(1), 1, gen_random_uuid())$$, 'P0001', 'not_found', 'RPC สาธารณะ: เควสของ alice → not_found');
select tests.as_anon();
select throws_ok($$select public.log_quest(tests.qa(1), 1, gen_random_uuid())$$, '42501', null, 'anon เรียก log_quest ไม่ได้');
select tests.as_service();

-- =========================================================================
-- 13) check_ledger v2 + โครงสร้างฟังก์ชัน
-- =========================================================================
select app_private.cancel_timer_at(tests.ua(), tests.rid(95), now());
select tests.as_user(tests.ua());
select is((select coalesce(sum(violations), 0)::int from public.check_ledger()), 0, 'check_ledger alice = 0');
select tests.as_user(tests.uc());
select is((select coalesce(sum(violations), 0)::int from public.check_ledger()), 0, 'check_ledger carol = 0');
select tests.as_user(tests.ud());
select is((select coalesce(sum(violations), 0)::int from public.check_ledger()), 0, 'check_ledger dave (refund=false) = 0');

-- จงใจทำข้อมูลเสียของ bob: ลบ completion ทิ้งทั้งที่มี award
select tests.as_service();
select tests.lq('bz', tests.ub(), 'b0000000-0000-0000-0000-000000000001', 1, 96, now());
select tests.as_user(tests.ub());
select is((select coalesce(sum(violations), 0)::int from public.check_ledger()), 0, 'check_ledger bob ก่อนทำเสีย = 0');
select tests.as_service();
delete from public.quest_completions where user_id = tests.ub();
select tests.as_user(tests.ub());
select is((select violations::int from public.check_ledger() where check_name = 'completion_without_award'), 1, 'C1 จับ award ที่ไม่มี completion');
select is((select violations::int from public.check_ledger() where check_name = 'completion_state_mismatch'), 1, 'C6 จับ completion ที่ไม่ตรงกับ log');
select tests.as_service();
insert into public.active_timers (user_id, quest_id, started_at)
values (tests.ub(), 'b0000000-0000-0000-0000-000000000001', now() - interval '48 hours');
select tests.as_user(tests.ub());
select is((select violations::int from public.check_ledger() where check_name = 'timer_valid'), 1, 'C9 จับ timer ที่ไม่ใช่ minutes / เก่าเกิน 24 ชม.');
select tests.as_service();

select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname in ('public', 'app_private') and p.prosecdef
             and not coalesce(p.proconfig::text[] @> array['search_path=""'], false)),
          0, 'ทุกฟังก์ชัน DEFINER มี search_path = ''''');
select is((select count(*)::int from (select proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' group by proname having count(*) > 1) d), 0, 'ไม่มีฟังก์ชันชื่อซ้ำใน public (กัน PGRST203)');

select * from finish();
rollback;
