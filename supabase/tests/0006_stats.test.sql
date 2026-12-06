-- pgTAP: 0006_stats (Phase 5)  รันด้วย `supabase test db`
begin;
select plan(40);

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
create or replace function tests.ct(p_k text, p_t uuid, p_n int, p_at timestamptz)
returns void language plpgsql as $$
begin insert into _r values (p_k, app_private.complete_task_at(tests.ua(), p_t, tests.rid(p_n), p_at)); end $$;
create or replace function tests.st(p_range text) returns jsonb language sql as $$
  select public.get_stats(p_range, '2025-03-20 12:00+07') $$;
grant usage on schema tests to authenticated, anon;
grant execute on all functions in schema tests to authenticated, anon;

insert into auth.users (id, email) values (tests.ua(), 'alice@example.com'), (tests.ub(), 'bob@example.com');
insert into public.categories (id, user_id, name, color) values
  ('c1000000-0000-0000-0000-000000000001', tests.ua(), 'ชีววิทยา', '#2E8C86');
insert into public.quests (id, user_id, title, category_id, goal_type, goal_value, schedule, coins, start_date) values
  (tests.qa(1), tests.ua(), 'ติ๊กทุกวัน', null, 'check', 1, '{"kind":"daily"}', 10, '2025-01-01'),
  (tests.qa(2), tests.ua(), 'อ่านชีวะ', 'c1000000-0000-0000-0000-000000000001', 'minutes', 30, '{"kind":"daily"}', 5, '2025-01-01'),
  (tests.qa(3), tests.ua(), 'สัปดาห์ละ 2', null, 'count', 1, '{"kind":"times_per_week","n":2}', 30, '2025-01-01'),
  (tests.qa(4), tests.ua(), 'ทุกวันพฤหัส', null, 'check', 1, '{"kind":"days","weekdays":[4]}', 4, '2025-01-01'),
  (tests.qa(5), tests.ua(), 'ดื่มน้ำ', null, 'check', 1, '{"kind":"daily"}', 1, '2025-01-01'),
  (tests.qa(6), tests.ua(), 'นอนเร็ว', null, 'check', 1, '{"kind":"daily"}', 1, '2025-01-01'),
  (tests.qa(7), tests.ua(), 'อ่านวันอาทิตย์', null, 'minutes', 100, '{"kind":"days","weekdays":[0]}', 7, '2025-01-01');
insert into public.tasks (id, user_id, title, difficulty, coins) values
  ('d1000000-0000-0000-0000-000000000001', tests.ua(), 'งานหนึ่ง', 'mid', 10);

select tests.as_service();
-- สัปดาห์ก่อน: 10 มี.ค. อ่าน 60 นาที
select tests.lq('p1', tests.qa(2), 60, 1, '2025-03-10 10:00+07');
-- 16 มี.ค. (อา): เควส 7 อ่าน 30 นาที ไม่ถึงเป้า
select tests.lq('s1', tests.qa(7), 30, 2, '2025-03-16 10:00+07');
-- 17 (จ): q1 + weekly q3
select tests.lq('a1', tests.qa(1), 1, 3, '2025-03-17 10:00+07');
select tests.lq('a2', tests.qa(3), 1, 4, '2025-03-17 11:00+07');
-- 18 (อ): q1 q5 + q2 20 นาที + weekly q3 -> ครบ n=2
select tests.lq('b1', tests.qa(1), 1, 5, '2025-03-18 10:00+07');
select tests.lq('b2', tests.qa(5), 1, 6, '2025-03-18 10:05+07');
select tests.lq('b3', tests.qa(2), 20, 7, '2025-03-18 10:10+07');
select tests.lq('b4', tests.qa(3), 1, 8, '2025-03-18 11:00+07');
-- 19 (พ): q1 q5 q6 (3/4)
select tests.lq('c1', tests.qa(1), 1, 9, '2025-03-19 10:00+07');
select tests.lq('c2', tests.qa(5), 1, 10, '2025-03-19 10:05+07');
select tests.lq('c3', tests.qa(6), 1, 11, '2025-03-19 10:10+07');
select tests.ct('t1', 'd1000000-0000-0000-0000-000000000001', 12, '2025-03-19 12:00+07');
-- 20 (พฤ, วันนี้): ครบทั้ง 5 เควส q2 ทำ 45 นาที
select tests.lq('d1', tests.qa(1), 1, 13, '2025-03-20 09:00+07');
select tests.lq('d2', tests.qa(2), 45, 14, '2025-03-20 09:05+07');
select tests.lq('d3', tests.qa(4), 1, 15, '2025-03-20 09:10+07');
select tests.lq('d4', tests.qa(5), 1, 16, '2025-03-20 09:15+07');
select tests.lq('d5', tests.qa(6), 1, 17, '2025-03-20 09:20+07');
select tests.as_user(tests.ua());

select throws_ok($$select public.get_stats('week')$$, 'P0001', 'invalid_input', 'range ไม่รู้จัก → invalid_input');
select throws_ok($$select public.get_stats(null)$$, 'P0001', 'invalid_input', 'range null → invalid_input');

-- last7
select is(jsonb_array_length(tests.st('last7')->'buckets'), 7, 'last7 มี 7 bucket');
select is(tests.st('last7')->>'date_from', '2025-03-14', 'last7 เริ่ม 14 มี.ค.');
select is(tests.st('last7')->>'date_to', '2025-03-20', 'last7 จบวันนี้');
select is((tests.st('last7')->'buckets'->6->>'hours')::numeric, 0.75, 'bucket วันนี้ 45 นาที = 0.75 ชม.');
select is((tests.st('last7')->'buckets'->2->>'hours')::numeric, 0.5, 'bucket 16 มี.ค. (เควส 7) 0.5 ชม.');
select is((tests.st('last7')->'totals'->>'hours')::numeric, 1.58, 'ชั่วโมงรวม 95 นาที (นับเฉพาะ minutes)');
select is((tests.st('last7')->'totals'->>'completions')::int, 13, 'ทำสำเร็จ = completion เควส 12 + งาน 1');
select is((tests.st('last7')->'totals'->>'coins_earned')::int, 94, 'Coins ที่ได้ 94');
select is((tests.st('last7')->'totals'->>'perfect_days')::int, 1, 'perfect day 1 วัน (weekly ไม่นับ)');
select is((tests.st('last7')->>'prev_change_pct')::int, 58, 'เทียบสัปดาห์ก่อน +58%');

-- last30 / year
select is(jsonb_array_length(tests.st('last30')->'buckets'), 30, 'last30 มี 30 bucket');
select is((tests.st('last30')->'totals'->>'hours')::numeric, 2.58, 'last30 รวมสัปดาห์ก่อนด้วย');
select is((tests.st('last30')->>'prev_change_pct'), null, 'last30 ช่วงก่อนเป็น 0 → null');
select is(jsonb_array_length(tests.st('year')->'buckets'), 12, 'year มี 12 bucket');
select is((tests.st('year')->'buckets'->2->>'hours')::numeric, 2.58, 'bucket มี.ค. 2.58 ชม.');
select is(tests.st('year')->'buckets'->0->>'date_from', '2025-01-01', 'bucket แรกเริ่ม 1 ม.ค.');
select is(tests.st('year')->'buckets'->11->>'date_to', '2025-12-31', 'bucket สุดท้ายจบ 31 ธ.ค.');
select is((tests.st('year')->>'prev_change_pct'), null, 'year ปีก่อนเป็น 0 → null');
select is((tests.st('year')->'totals'->>'perfect_days')::int, 1, 'year perfect day 1');

-- หมวด / อันดับ
select is(tests.st('last7')->'hours_by_category'->0->>'name', 'ชีววิทยา', 'หมวดชั่วโมงมากสุด');
select is((tests.st('last7')->'hours_by_category'->0->>'hours')::numeric, 1.08, 'ชีววิทยา 65 นาที');
select is(tests.st('last7')->'hours_by_category'->1->>'name', 'ไม่มีหมวด', 'เควสไม่มีหมวด → ไม่มีหมวด');
select is(tests.st('last7')->'top_quests'->0->>'name', 'ติ๊กทุกวัน', 'อันดับ 1');
select is((tests.st('last7')->'top_quests'->0->>'completions')::int, 4, 'อันดับ 1 ทำ 4 ครั้ง');
select is((tests.st('last7')->'top_quests'->0->>'coins')::int, 40, 'อันดับ 1 ได้ 40 Coins');
select is(jsonb_array_length(tests.st('last7')->'top_quests'), 5, 'top 5');

-- heatmap
select is(jsonb_array_length(tests.st('last7')->'heatmap'), 140, 'heatmap 140 วัน');
select is(tests.st('last7')->'heatmap'->139->>'date', '2025-03-20', 'ช่องสุดท้ายคือวันนี้');
select is((tests.st('last7')->'heatmap'->139->>'level')::int, 4, 'วันนี้ครบทุกเควส = 4');
select is((select (e->>'level')::int from jsonb_array_elements(tests.st('last7')->'heatmap') e where e->>'date' = '2025-03-19'), 3, '3/4 = ระดับ 3');
select is((select (e->>'level')::int from jsonb_array_elements(tests.st('last7')->'heatmap') e where e->>'date' = '2025-03-18'), 2, '2/4 (weekly ไม่ช่วย) = ระดับ 2');
select is((select (e->>'level')::int from jsonb_array_elements(tests.st('last7')->'heatmap') e where e->>'date' = '2025-03-17'), 1, '1/4 = ระดับ 1');
select is((select (e->>'level')::int from jsonb_array_elements(tests.st('last7')->'heatmap') e where e->>'date' = '2025-03-15'), 0, 'ไม่มีกิจกรรม = ระดับ 0');

-- ผู้ใช้อื่นไม่ปน
select tests.as_user(tests.ub());
select is((tests.st('last7')->'totals'->>'hours')::numeric, 0.0, 'bob ไม่เห็นชั่วโมงของ alice');
select is((tests.st('last7')->'totals'->>'coins_earned')::int, 0, 'bob ไม่เห็น Coins ของ alice');
select is(jsonb_array_length(tests.st('last7')->'top_quests'), 0, 'bob ไม่มีอันดับ');
select is(jsonb_array_length(tests.st('last7')->'hours_by_category'), 0, 'bob ไม่มีหมวด');
select tests.as_anon();
select throws_ok($$select public.get_stats('last7')$$, '42501', null, 'anon เรียกไม่ได้');
select tests.as_service();

select * from finish();
rollback;
