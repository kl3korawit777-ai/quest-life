-- pgTAP: 0004_rewards (Phase 3)  รันด้วย `supabase test db`
begin;
select plan(47);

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
create or replace function tests.uc() returns uuid language sql as $$ select 'cccccccc-0000-0000-0000-000000000003'::uuid $$;
create or replace function tests.ud() returns uuid language sql as $$ select 'dddddddd-0000-0000-0000-000000000004'::uuid $$;
create or replace function tests.rid(n int) returns uuid language sql as $$ select ('99999999-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;
create or replace function tests.rw(n int) returns uuid language sql as $$ select ('e0000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;
create or replace function tests.tk(n int) returns uuid language sql as $$ select ('f0000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;
create temp table _r (k text primary key, v jsonb);
create or replace function tests.j(p_k text) returns jsonb language sql as $$ select v from _r where k = p_k $$;
create or replace function tests.rd(p_k text, p_uid uuid, p_reward uuid, p_n int, p_at timestamptz)
returns void language plpgsql as $$
begin insert into _r values (p_k, app_private.redeem_reward_at(p_uid, p_reward, tests.rid(p_n), p_at)); end $$;
create or replace function tests.ct(p_k text, p_uid uuid, p_task uuid, p_n int, p_at timestamptz)
returns void language plpgsql as $$
begin insert into _r values (p_k, app_private.complete_task_at(p_uid, p_task, tests.rid(p_n), p_at)); end $$;
create or replace function tests.ut(p_k text, p_uid uuid, p_task uuid, p_n int, p_at timestamptz)
returns void language plpgsql as $$
begin insert into _r values (p_k, app_private.uncomplete_task_at(p_uid, p_task, tests.rid(p_n), p_at)); end $$;
grant usage on schema tests to authenticated, anon;
grant execute on all functions in schema tests to authenticated, anon;

insert into auth.users (id, email) values
  (tests.ua(), 'alice@example.com'), (tests.ub(), 'bob@example.com'),
  (tests.uc(), 'carol@example.com'), (tests.ud(), 'dave@example.com');

-- ข้อมูลตั้งต้น
insert into public.tasks (id, user_id, title, difficulty, coins) values
  (tests.tk(1), tests.ua(), 'งานแรก', 'hard', 100),
  (tests.tk(2), tests.ua(), 'งานสอง', 'hard', 250),
  (tests.tk(3), tests.uc(), 'งานของ carol', 'mid', 60),
  (tests.tk(4), tests.ud(), 'งานของ dave', 'mid', 60);
insert into public.rewards (id, user_id, title, icon_key, cost, type, stock_remaining) values
  (tests.rw(1), tests.ua(), 'ชานม', 'cup', 100, 'repeat', null),
  (tests.rw(2), tests.ua(), 'ครั้งเดียว', 'game', 40, 'once', 1),
  (tests.rw(3), tests.ua(), 'จำกัด 2', 'play', 10, 'stock', 2),
  (tests.rw(4), tests.ua(), 'ซ่อนแล้ว', 'bag', 5, 'repeat', null),
  (tests.rw(5), tests.ua(), 'แพง', 'moon', 500, 'repeat', null),
  (tests.rw(6), tests.uc(), 'carol 50', 'cup', 50, 'repeat', null),
  (tests.rw(7), tests.uc(), 'carol 80', 'cup', 80, 'repeat', null),
  (tests.rw(8), tests.ud(), 'dave 10', 'cup', 10, 'repeat', null),
  (tests.rw(9), tests.ud(), 'dave 20', 'cup', 20, 'repeat', null);
update public.rewards set archived_at = now() where id = tests.rw(4);

-- =========================================================================
-- 1) constraint / สิทธิ์
-- =========================================================================
select throws_ok($$insert into public.rewards (user_id, title, icon_key, cost, type, stock_remaining) values (tests.ua(), 'x', 'cup', 10, 'repeat', 3)$$, '23514', null, 'repeat ต้องไม่มี stock');
select throws_ok($$insert into public.rewards (user_id, title, icon_key, cost, type) values (tests.ua(), 'x', 'cup', 10, 'once')$$, '23514', null, 'once ต้องมี stock');
select throws_ok($$insert into public.rewards (user_id, title, icon_key, cost, type, stock_remaining) values (tests.ua(), 'x', 'cup', 10, 'stock', -1)$$, '23514', null, 'stock ติดลบไม่ได้');
select throws_ok($$insert into public.rewards (user_id, title, icon_key, cost, type) values (tests.ua(), 'x', 'cup', 0, 'repeat')$$, '23514', null, 'ราคา 0 ไม่ได้');

select tests.as_user(tests.ua());
select lives_ok($$insert into public.rewards (title, icon_key, cost, type) values ('ใหม่', 'cup', 30, 'repeat')$$, 'client เพิ่มรางวัลได้');
select throws_ok($$insert into public.redemptions (reward_id, reward_title, cost, ledger_id) values (tests.rw(1), 'x', 1, gen_random_uuid())$$, '42501', null, 'client insert redemptions ไม่ได้');
select throws_ok($$update public.rewards set type = 'repeat', stock_remaining = null where id = tests.rw(2)$$, '42501', null, 'client แก้ type ไม่ได้');
select lives_ok($$update public.rewards set stock_remaining = 5 where id = tests.rw(3)$$, 'client เติม stock ได้');
select lives_ok($$update public.rewards set stock_remaining = 2 where id = tests.rw(3)$$, 'ตั้ง stock กลับ');
select tests.as_service();

-- =========================================================================
-- 2) redeem_reward
-- =========================================================================
select tests.ct('c1', tests.ua(), tests.tk(1), 1, '2026-12-07 10:00+07');
select tests.rd('r1', tests.ua(), tests.rw(1), 2, '2026-12-07 10:01+07');
select is(tests.j('r1')->>'balance', '0', 'แลกตอน Coins พอดีราคาได้ balance = 0');
select is((select coins_delta from public.ledger where id = (select ledger_id from public.redemptions where id = (tests.j('r1')->>'redemption_id')::uuid)), -100, 'ledger −cost');
select throws_ok($$select tests.rd('x', tests.ua(), tests.rw(1), 3, '2026-12-07 10:02+07')$$, 'P0001', 'insufficient_coins', 'Coins ไม่พอ → insufficient_coins');
select is((app_private.redeem_reward_at(tests.ua(), tests.rw(1), tests.rid(2), '2026-12-07 10:05+07'))->>'replayed', 'true', 'replay คืนผลเดิม');
select is((select count(*)::int from public.redemptions where user_id = tests.ua()), 1, 'replay ไม่เพิ่ม redemption');
select throws_ok($$select app_private.redeem_reward_at(tests.ua(), tests.rw(2), tests.rid(2), now())$$, 'P0001', 'invalid_input', 'request_id เดิม args ต่าง → invalid_input');

select tests.ct('c2', tests.ua(), tests.tk(2), 4, '2026-12-07 10:10+07');
select tests.rd('r2', tests.ua(), tests.rw(2), 5, '2026-12-07 10:11+07');
select is((select stock_remaining from public.rewards where id = tests.rw(2)), 0, 'once: stock เหลือ 0');
select throws_ok($$select tests.rd('x', tests.ua(), tests.rw(2), 6, '2026-12-07 10:12+07')$$, 'P0001', 'reward_sold_out', 'once แลกซ้ำไม่ได้');
select tests.rd('r3a', tests.ua(), tests.rw(3), 7, '2026-12-07 10:13+07');
select tests.rd('r3b', tests.ua(), tests.rw(3), 8, '2026-12-07 10:14+07');
select throws_ok($$select tests.rd('x', tests.ua(), tests.rw(3), 9, '2026-12-07 10:15+07')$$, 'P0001', 'reward_sold_out', 'stock 2 แลกครั้งที่ 3 ไม่ได้');
select throws_ok($$select tests.rd('x', tests.ua(), tests.rw(4), 10, '2026-12-07 10:16+07')$$, 'P0001', 'reward_archived', 'archived → reward_archived');
select throws_ok($$select tests.rd('x', tests.ua(), tests.rw(6), 11, '2026-12-07 10:17+07')$$, 'P0001', 'not_found', 'รางวัลของคนอื่น → not_found');
select is(public.period_day(tests.ua(), '2026-12-07 10:11+07'), (select effective_date from public.ledger where reason = 'reward' and user_id = tests.ua() limit 1), 'effective_date = period_day');

-- balance ติดลบจากการ untick แล้ว redeem ถูกปฏิเสธ
select tests.ut('u2', tests.ua(), tests.tk(2), 12, '2026-12-07 10:20+07');
select is(app_private.balance(tests.ua()), -60, 'untick หลังแลก → balance ติดลบ');
select throws_ok($$select tests.rd('x', tests.ua(), tests.rw(1), 13, '2026-12-07 10:21+07')$$, 'P0001', 'insufficient_coins', 'balance ติดลบ → แลกไม่ได้');
select tests.ct('c2b', tests.ua(), tests.tk(2), 14, '2026-12-07 10:22+07');
select is(app_private.balance(tests.ua()), 190, 'ติ๊กใหม่ balance กลับมา 190');

-- =========================================================================
-- 3) get_coin_history
-- =========================================================================
delete from public.tasks where id = tests.tk(1);
select tests.as_user(tests.ua());
create temp table _h as select public.get_coin_history(3) as j;
grant select on _h to authenticated;
select is((select (j->>'earned_total')::int from _h), 350, 'earned_total สุทธิหลัง reversal (100+250−250+250)');
select is((select (j->>'spent_total')::int from _h), 160, 'spent_total = 100+40+10+10');
select is((select jsonb_array_length(j->'items') from _h), 3, 'p_limit จำกัดจำนวนรายการ');
select is((select j->'items'->0->>'label' from _h), 'งานสอง', 'รายการล่าสุดคือติ๊กงานสองใหม่');
select is((select j->'items'->1->>'label' from _h), 'งานสอง (ยกเลิก)', 'reversal มี label ยกเลิก');
select is((select jsonb_array_length((public.get_coin_history(100, (select (j->'items'->2->>'created_at')::timestamptz from _h)))->'items') from (select 1) z), 5, 'แบ่งหน้าด้วย p_before ได้ 5 รายการที่เหลือ');
select is((select (public.get_coin_history(100))->'items'->7->>'label'), 'งานที่ลบแล้ว', 'งานที่ลบแล้วมี label งานที่ลบแล้ว');
select ok((select (public.get_coin_history(100))->'items'->4->>'label') like 'แลก%', 'รายการแลกมี label แลก…');
select throws_ok($$select public.get_coin_history(0)$$, 'P0001', 'invalid_input', 'p_limit = 0 → invalid_input');
select throws_ok($$select public.get_coin_history(101)$$, 'P0001', 'invalid_input', 'p_limit = 101 → invalid_input');

-- =========================================================================
-- 4) get_today.nearest_reward
-- =========================================================================
select is((public.get_today('2026-12-07 12:00+07'))->'nearest_reward'->>'title', 'แพง', 'nearest = ราคาต่ำสุดที่ ≥ balance (190 → 500)');
select tests.as_service();
select tests.ct('cc', tests.uc(), tests.tk(3), 20, '2026-12-07 10:00+07');
select tests.ct('cd', tests.ud(), tests.tk(4), 21, '2026-12-07 10:00+07');
select tests.as_user(tests.uc());
select is((public.get_today('2026-12-07 12:00+07'))->'nearest_reward'->>'title', 'carol 80', 'carol: balance 60 → รางวัล 80');
select tests.as_user(tests.ud());
select is((public.get_today('2026-12-07 12:00+07'))->'nearest_reward'->>'title', 'dave 10', 'dave: ทุกอย่างแลกได้ → ราคาต่ำสุด');
select tests.as_user(tests.ub());
select ok((public.get_today('2026-12-07 12:00+07'))->'nearest_reward' = 'null'::jsonb, 'ไม่มีรางวัล → null');
select is((select count(*)::int from public.rewards), 0, 'bob ไม่เห็นรางวัลของคนอื่น');
select is((select count(*)::int from public.redemptions), 0, 'bob ไม่เห็น redemption ของคนอื่น');
select throws_ok($$select public.redeem_reward(tests.rw(1), gen_random_uuid())$$, 'P0001', 'not_found', 'RPC สาธารณะ: รางวัลของ alice → not_found');
select tests.as_anon();
select throws_ok($$select public.redeem_reward(tests.rw(1), gen_random_uuid())$$, '42501', null, 'anon แลกไม่ได้');
select throws_ok($$select public.get_coin_history()$$, '42501', null, 'anon ดูประวัติไม่ได้');
select tests.as_service();

-- =========================================================================
-- 5) check_ledger v3 (C7)
-- =========================================================================
select tests.as_user(tests.ua());
select is((select coalesce(sum(violations), 0)::int from public.check_ledger()), 0, 'check_ledger alice = 0');
select tests.as_service();
delete from public.redemptions where id = (tests.j('r1')->>'redemption_id')::uuid;
select tests.as_user(tests.ua());
select is((select violations::int from public.check_ledger() where check_name = 'redemption_ledger'), 1, 'C7 จับ ledger reward ที่ไม่มี redemption');
select tests.as_service();

select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname in ('public', 'app_private') and p.prosecdef
             and not coalesce(p.proconfig::text[] @> array['search_path=""'], false)), 0, 'ทุกฟังก์ชัน DEFINER มี search_path = ''''');
select is((select count(*)::int from (select proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' group by proname having count(*) > 1) d), 0, 'ไม่มีฟังก์ชันชื่อซ้ำใน public');

select * from finish();
rollback;
