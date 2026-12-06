-- pgTAP: 0002_tasks_ledger (Phase 1)  รันด้วย `supabase test db`
begin;
select plan(46);

create schema if not exists tests;
create or replace function tests.as_user(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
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
grant usage on schema tests to authenticated, anon;
grant execute on all functions in schema tests to authenticated, anon;

insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'alice@example.com'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'bob@example.com');

-- ข้อมูลตั้งต้น (ทำในฐานะเจ้าของตาราง: ข้าม RLS)
insert into public.categories (id, user_id, name, color) values
  ('a1000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'ชีววิทยา', '#2E8C86'),
  ('b1000000-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002', 'ฟิสิกส์', '#5B6FD1');
insert into public.tasks (id, user_id, title, difficulty, coins, due_date, category_id) values
  ('a2000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'งาน 1', 'mid', 10, null, 'a1000000-0000-0000-0000-000000000001'),
  ('a2000000-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001', 'งาน 2 พรุ่งนี้', 'easy', 5, '2026-03-11', null),
  ('a2000000-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000001', 'งาน 3 มะรืน', 'easy', 5, '2026-03-12', null);
insert into public.tasks (id, user_id, title, difficulty, coins) values
  ('b2000000-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002', 'งานของ bob', 'hard', 20);

-- =========================================================================
-- 1) complete / uncomplete + idempotency
-- =========================================================================
create temp table _r (k text primary key, v jsonb);
grant all on _r to authenticated;

insert into _r values ('c1', app_private.complete_task_at(
  'aaaaaaaa-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000001',
  '11111111-0000-0000-0000-000000000001', '2026-03-10 10:00:00+07'));

select is((select v->>'coins_delta' from _r where k = 'c1'), '10', 'complete_task ได้ Coins ตามงาน');
select is((select v->>'balance' from _r where k = 'c1'), '10', 'balance หลัง complete = 10');
select isnt((select completed_at from public.tasks where id = 'a2000000-0000-0000-0000-000000000001'), null, 'ตั้ง completed_at');
select is((select effective_date from public.ledger where user_id = 'aaaaaaaa-0000-0000-0000-000000000001'),
          date '2026-03-10', 'effective_date = period_day ของเวลาที่ทำ');

-- replay (request_id เดิม + args เดิม) → ผลเดิม ไม่เพิ่มแถว
select is((app_private.complete_task_at('aaaaaaaa-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000001',
            '11111111-0000-0000-0000-000000000001', '2026-03-10 10:05:00+07'))->>'replayed', 'true', 'replay คืน replayed = true');
select is((select count(*)::int from public.ledger where user_id = 'aaaaaaaa-0000-0000-0000-000000000001'), 1, 'replay ไม่เพิ่ม ledger');
-- request_id เดิมแต่ args ต่าง → invalid_input
select throws_ok($$select app_private.complete_task_at('aaaaaaaa-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000002',
  '11111111-0000-0000-0000-000000000001', now())$$, 'P0001', 'invalid_input', 'request_id ซ้ำแต่ args ต่าง → invalid_input');
-- request_id ใหม่ แต่งานเสร็จแล้ว
select throws_ok($$select app_private.complete_task_at('aaaaaaaa-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000001',
  '11111111-0000-0000-0000-000000000002', now())$$, 'P0001', 'already_completed', 'ทำซ้ำ → already_completed');
select throws_ok($$select app_private.complete_task_at('aaaaaaaa-0000-0000-0000-000000000001', 'b2000000-0000-0000-0000-000000000001',
  '11111111-0000-0000-0000-000000000003', now())$$, 'P0001', 'not_found', 'งานของคนอื่น → not_found');
select throws_ok($$select app_private.complete_task_at('aaaaaaaa-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000001',
  null, now())$$, 'P0001', 'invalid_input', 'ไม่มี request_id → invalid_input');
select throws_ok($$select app_private.complete_task_at(null, 'a2000000-0000-0000-0000-000000000001',
  '11111111-0000-0000-0000-000000000009', now())$$, 'P0001', 'unauthenticated', 'ไม่มี uid → unauthenticated');

-- uncomplete (refund_on_untick = true)
insert into _r values ('u1', app_private.uncomplete_task_at(
  'aaaaaaaa-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000001',
  '11111111-0000-0000-0000-000000000004', '2026-03-10 11:00:00+07'));
select is((select v->>'coins_delta' from _r where k = 'u1'), '-10', 'uncomplete คืน Coins ตามค่าที่ได้ตอน award');
select is((select v->>'balance' from _r where k = 'u1'), '0', 'balance หลัง uncomplete = 0');
select is((select completed_at from public.tasks where id = 'a2000000-0000-0000-0000-000000000001'), null, 'ล้าง completed_at');
select is((select count(*)::int from public.ledger where reverses_id is not null), 1, 'มีแถว reversal 1 แถว');
select throws_ok($$select app_private.uncomplete_task_at('aaaaaaaa-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000001',
  '11111111-0000-0000-0000-000000000005', now())$$, 'P0001', 'not_completed', 'ยกเลิกซ้ำ → not_completed');

-- ติ๊กใหม่หลังคืน → ได้อีกครั้ง (award ใหม่)
insert into _r values ('c2', app_private.complete_task_at(
  'aaaaaaaa-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000001',
  '11111111-0000-0000-0000-000000000006', '2026-03-10 12:00:00+07'));
select is((select v->>'balance' from _r where k = 'c2'), '10', 'ติ๊กใหม่หลังคืน ได้ Coins อีกครั้ง');

-- แก้ coins ของงานหลังเสร็จ แล้ว uncomplete → คืนตามค่าที่ได้จริง ไม่ใช่ค่าปัจจุบัน
update public.tasks set coins = 99 where id = 'a2000000-0000-0000-0000-000000000001';
insert into _r values ('u2', app_private.uncomplete_task_at(
  'aaaaaaaa-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000001',
  '11111111-0000-0000-0000-000000000007', '2026-03-10 12:30:00+07'));
select is((select v->>'coins_delta' from _r where k = 'u2'), '-10', 'คืนตามที่ได้จริง (10) แม้ coins ของงานเปลี่ยนเป็น 99');
update public.tasks set coins = 10 where id = 'a2000000-0000-0000-0000-000000000001';

-- refund_on_untick = false
update public.profiles set settings = settings || '{"refund_on_untick":false}'::jsonb
 where user_id = 'aaaaaaaa-0000-0000-0000-000000000001';
select app_private.complete_task_at('aaaaaaaa-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000001',
  '11111111-0000-0000-0000-000000000008', '2026-03-10 13:00:00+07');
insert into _r values ('u3', app_private.uncomplete_task_at(
  'aaaaaaaa-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000001',
  '11111111-0000-0000-0000-000000000010', '2026-03-10 13:10:00+07'));
select is((select v->>'coins_delta' from _r where k = 'u3'), '0', 'refund_on_untick = false → ไม่คืน Coins');
insert into _r values ('c3', app_private.complete_task_at(
  'aaaaaaaa-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000001',
  '11111111-0000-0000-0000-000000000011', '2026-03-10 13:20:00+07'));
select is((select v->>'coins_delta' from _r where k = 'c3'), '0', 'ติ๊กซ้ำหลังไม่คืน → ไม่ได้ซ้ำ (กันปั๊ม Coins)');
select is((select v->>'balance' from _r where k = 'c3'), '10', 'balance คงที่ 10');
update public.profiles set settings = settings || '{"refund_on_untick":true}'::jsonb
 where user_id = 'aaaaaaaa-0000-0000-0000-000000000001';

-- =========================================================================
-- 2) get_today
-- =========================================================================
select tests.as_user('aaaaaaaa-0000-0000-0000-000000000001');
create temp table _t as select public.get_today('2026-03-10 14:00:00+07') as j;
grant select on _t to authenticated;
select is((select j->>'day' from _t), '2026-03-10', 'get_today.day');
select is((select j->>'balance' from _t), '10', 'get_today.balance');
select is((select j->>'today_gain' from _t), '10', 'today_gain = ได้สุทธิของวันนี้');
select is((select jsonb_array_length(j->'tasks'->'done_today') from _t), 1, 'done_today 1 งาน');
select is((select jsonb_array_length(j->'tasks'->'open') from _t), 1, 'open: ไม่รวมงานที่กำหนดเลยพรุ่งนี้ (มะรืนไม่ขึ้น)');
select is((select j->'tasks'->'done_today'->0->'category'->>'name' from _t), 'ชีววิทยา', 'แนบข้อมูลหมวดมากับงาน');
select is((select j->'tasks'->'open'->0->>'title' from _t), 'งาน 2 พรุ่งนี้', 'งานพรุ่งนี้อยู่ใน open');
-- ข้ามวัน (ก่อน/หลัง 04:00)
select is((select (public.get_today('2026-03-11 03:30:00+07'))->>'day'), '2026-03-10', 'ก่อน 04:00 ยังนับเป็นวันเดิม');
select is((select (public.get_today('2026-03-11 10:00:00+07'))->>'today_gain'), '0', 'วันถัดไป today_gain = 0');
select is((select jsonb_array_length((public.get_today('2026-03-11 10:00:00+07'))->'tasks'->'done_today')), 0, 'วันถัดไป done_today ว่าง');

-- =========================================================================
-- 3) RLS / สิทธิ์
-- =========================================================================
select is((select count(*)::int from public.tasks), 3, 'alice เห็นเฉพาะงานตัวเอง');
select is((select count(*)::int from public.ledger where user_id = 'bbbbbbbb-0000-0000-0000-000000000002'), 0, 'alice ไม่เห็น ledger ของ bob');
select throws_ok($$insert into public.ledger (coins_delta, reason, ref_type, effective_date) values (100, 'adjust', null, current_date)$$,
  '42501', null, 'client insert ledger ตรง ๆ ไม่ได้');
select throws_ok($$update public.tasks set completed_at = now() where id = 'a2000000-0000-0000-0000-000000000002'$$,
  '42501', null, 'client แก้ completed_at ตรง ๆ ไม่ได้');
select throws_ok($$insert into public.tasks (title, difficulty, coins, category_id)
  values ('x', 'easy', 1, 'b1000000-0000-0000-0000-000000000001')$$,
  '23503', null, 'ผูกงานกับหมวดของคนอื่นไม่ได้ (composite FK)');
select throws_ok($$select * from public.request_log$$, '42501', null, 'client อ่าน request_log ไม่ได้');
select throws_ok($$select public.complete_task('b2000000-0000-0000-0000-000000000001', gen_random_uuid())$$,
  'P0001', 'not_found', 'RPC สาธารณะ: งานของ bob → not_found');
select is((public.complete_task('a2000000-0000-0000-0000-000000000002', gen_random_uuid()))->>'coins_delta', '5', 'RPC สาธารณะ complete_task ใช้ auth.uid()');
select tests.as_anon();
select throws_ok($$select public.get_today()$$, '42501', null, 'anon เรียก get_today ไม่ได้');
select throws_ok($$select public.complete_task(gen_random_uuid(), gen_random_uuid())$$, '42501', null, 'anon เรียก complete_task ไม่ได้');
select tests.as_service();

-- =========================================================================
-- 4) append-only + check_ledger
-- =========================================================================
select throws_ok($$update public.ledger set coins_delta = 1$$, '55000', null, 'ledger UPDATE ไม่ได้แม้เป็นเจ้าของ');
select throws_ok($$delete from public.ledger$$, '55000', null, 'ledger DELETE ไม่ได้แม้เป็นเจ้าของ');
select throws_ok($$truncate public.ledger$$, null, null, 'ledger TRUNCATE ไม่ได้แม้เป็นเจ้าของ (trigger หรือ FK ก็ได้)');

select tests.as_user('aaaaaaaa-0000-0000-0000-000000000001');
select is((select coalesce(sum(violations), 0)::int from public.check_ledger()), 0, 'check_ledger ไม่พบข้อผิดหลังใช้งานปกติ');
select tests.as_service();
-- จงใจสร้างข้อผิด: award ซ้อนบนงานเดียวกัน
insert into public.ledger (user_id, coins_delta, reason, ref_type, ref_id, effective_date)
values ('aaaaaaaa-0000-0000-0000-000000000001', 10, 'task', 'task', 'a2000000-0000-0000-0000-000000000001', '2026-03-10');
select tests.as_user('aaaaaaaa-0000-0000-0000-000000000001');
select is((select violations::int from public.check_ledger() where check_name = 'double_award'), 1, 'check_ledger จับ double_award ได้');

select * from finish();
rollback;
