-- pgTAP: 0008_goals (Phase 8)  รันด้วย `supabase test db`
begin;
select plan(34);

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
create or replace function tests.cg(p_k text, p_g uuid, p_n int, p_at timestamptz)
returns void language plpgsql as $$
begin insert into _r values (p_k, app_private.complete_goal_at(tests.ua(), p_g, tests.rid(p_n), p_at)); end $$;
create or replace function tests.ug(p_k text, p_g uuid, p_n int, p_at timestamptz)
returns void language plpgsql as $$
begin insert into _r values (p_k, app_private.uncomplete_goal_at(tests.ua(), p_g, tests.rid(p_n), p_at)); end $$;
create or replace function tests.gid(n int) returns uuid language sql as $$ select ('b0000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;
create or replace function tests.bal() returns int language sql as $$ select coalesce(sum(coins_delta), 0)::int from public.ledger $$;
grant usage on schema tests to authenticated, anon;
grant execute on all functions in schema tests to authenticated, anon;

insert into auth.users (id, email) values (tests.ua(), 'alice@example.com'), (tests.ub(), 'bob@example.com');
insert into public.goals (id, user_id, title, horizon, due_date, bonus_coins) values
  (tests.gid(1), tests.ua(), 'สอบเข้าหมอ', 'long', '2026-03-01', 300),
  (tests.gid(2), tests.ua(), 'อ่านจบบทที่ 3', 'short', null, 0),
  (tests.gid(3), tests.ua(), 'ฟิสิกส์ 80%', 'mid', '2025-06-01', 100);

-- 1) complete / replay / already_completed
select tests.cg('c1', tests.gid(1), 1, '2025-03-10 10:00+07');
select is((tests.j('c1')->>'coins_delta')::int, 300, 'complete_goal ได้โบนัส 300');
select is((tests.j('c1')->>'balance')::int, 300, 'balance = 300');
select isnt((select done_at from public.goals where id = tests.gid(1)), null, 'ตั้ง done_at');
select tests.cg('c1r', tests.gid(1), 1, '2025-03-10 10:00:05+07');
select is((tests.j('c1r')->>'replayed')::boolean, true, 'request_id เดิม = replay');
select is(tests.bal(), 300, 'replay ไม่ได้ซ้ำ');
select throws_ok($$select tests.cg('x', tests.gid(1), 2, '2025-03-10 10:01+07')$$, 'P0001', 'already_completed', 'ติ๊กซ้ำ → already_completed');

-- 2) uncomplete / not_completed / ติ๊กใหม่
select tests.ug('u1', tests.gid(1), 3, '2025-03-10 11:00+07');
select is((tests.j('u1')->>'coins_delta')::int, -300, 'uncomplete คืน 300');
select is(tests.bal(), 0, 'balance กลับเป็น 0');
select is((select done_at from public.goals where id = tests.gid(1)), null, 'done_at ว่าง');
select throws_ok($$select tests.ug('x', tests.gid(1), 4, '2025-03-10 11:01+07')$$, 'P0001', 'not_completed', 'ยกเลิกซ้ำ → not_completed');
select tests.cg('c1b', tests.gid(1), 5, '2025-03-10 12:00+07');
select is(tests.bal(), 300, 'ติ๊กใหม่ได้อีกครั้ง');

-- 3) โบนัส 0 ไม่สร้างแถว ledger
select tests.cg('c2', tests.gid(2), 6, '2025-03-10 13:00+07');
select is((tests.j('c2')->>'coins_delta')::int, 0, 'โบนัส 0 → delta 0');
select is((select count(*)::int from public.ledger where ref_id = tests.gid(2)), 0, 'ไม่มีแถว ledger');
select tests.ug('u2', tests.gid(2), 7, '2025-03-10 13:05+07');
select is((tests.j('u2')->>'coins_delta')::int, 0, 'ยกเลิกโบนัส 0 → delta 0');

-- 4) refund_on_untick = false: ไม่คืน และติ๊กใหม่ไม่ได้ซ้ำ
update public.profiles set settings = jsonb_set(settings, '{refund_on_untick}', 'false') where user_id = tests.ua();
select tests.cg('c3', tests.gid(3), 8, '2025-03-11 10:00+07');
select tests.ug('u3', tests.gid(3), 9, '2025-03-11 10:05+07');
select is((tests.j('u3')->>'coins_delta')::int, 0, 'ปิด refund → ไม่คืน');
select tests.cg('c3b', tests.gid(3), 10, '2025-03-11 10:10+07');
select is((tests.j('c3b')->>'coins_delta')::int, 0, 'ติ๊กใหม่ไม่ได้ Coins ซ้ำ');
select is(tests.bal(), 400, 'balance 300 + 100 (ครั้งเดียว)');
update public.profiles set settings = jsonb_set(settings, '{refund_on_untick}', 'true') where user_id = tests.ua();

-- 5) ประวัติ Coins ใช้ชื่อเป้าหมาย; ลบเป้าที่สำเร็จแล้ว Coins ไม่หาย
select tests.as_user(tests.ua());
select ok((select bool_or(i->>'label' = 'สอบเข้าหมอ') from jsonb_array_elements(public.get_coin_history()->'items') i), 'label ของ goal = ชื่อเป้าหมาย');
select lives_ok($$delete from public.goals where id = 'b0000000-0000-0000-0000-000000000001'$$, 'ลบเป้าที่สำเร็จแล้วได้');
select is(tests.bal(), 400, 'ลบเป้า Coins ไม่หาย');
select ok((select bool_or(i->>'label' = 'เป้าหมายที่ลบแล้ว') from jsonb_array_elements(public.get_coin_history()->'items') i), 'เป้าที่ลบแล้ว label ทั่วไป');
select is((select count(*)::int from public.check_ledger() where violations > 0 and check_name <> 'balance_info'), 0, 'check_ledger = 0 (หลังลบเป้า)');

-- 6) สิทธิ์คอลัมน์ / CHECK / RLS
select throws_ok($$update public.goals set done_at = now() where id = 'b0000000-0000-0000-0000-000000000002'$$, '42501', null, 'แก้ done_at ตรงไม่ได้');
select throws_ok($$insert into public.goals (title, horizon, done_at) values ('x', 'short', now())$$, '42501', null, 'insert done_at ตรงไม่ได้');
select lives_ok($$insert into public.goals (title, horizon, due_date, bonus_coins) values ('ใหม่', 'short', '2025-12-31', 30)$$, 'เพิ่มเป้าหมายตรงได้');
select throws_ok($$insert into public.goals (title, horizon) values ('', 'short')$$, '23514', null, 'ชื่อว่างไม่ได้');
select throws_ok($$insert into public.goals (title, horizon) values (repeat('ก', 121), 'short')$$, '23514', null, 'ชื่อ > 120 ไม่ได้');
select throws_ok($$insert into public.goals (title, horizon) values ('x', 'forever')$$, '23514', null, 'horizon ผิดไม่ได้');
select throws_ok($$insert into public.goals (title, horizon, bonus_coins) values ('x', 'short', 10001)$$, '23514', null, 'โบนัส > 10000 ไม่ได้');
select throws_ok($$insert into public.goals (title, horizon, bonus_coins) values ('x', 'short', -1)$$, '23514', null, 'โบนัสติดลบไม่ได้');

select tests.as_user(tests.ub());
select is((select count(*)::int from public.goals), 0, 'bob ไม่เห็นเป้าของ alice');
select throws_ok($$select public.complete_goal('b0000000-0000-0000-0000-000000000002', gen_random_uuid())$$, 'P0001', 'not_found', 'bob ติ๊กเป้าของ alice → not_found');
select throws_ok($$select public.uncomplete_goal('b0000000-0000-0000-0000-000000000003', gen_random_uuid())$$, 'P0001', 'not_found', 'bob ยกเลิกเป้าของ alice → not_found');
select tests.as_anon();
select throws_ok($$select public.complete_goal('b0000000-0000-0000-0000-000000000002', gen_random_uuid())$$, '42501', null, 'anon เรียกไม่ได้');
select tests.as_service();

select * from finish();
rollback;
