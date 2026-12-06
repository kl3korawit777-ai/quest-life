-- pgTAP: 0009_month_items — items ในปฏิทินแสดงเฉพาะเควสที่ระบุวัน
begin;
select plan(5);

insert into auth.users (id, email) values ('aaaaaaaa-0000-0000-0000-000000000001', 'alice@example.com');
insert into public.quests (id, user_id, title, goal_type, goal_value, schedule, coins, start_date) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'ทุกวัน', 'check', 1, '{"kind":"daily"}', 1, '2025-01-01'),
  ('a0000000-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001', 'ทุกพุธ', 'check', 1, '{"kind":"days","weekdays":[3]}', 1, '2025-01-01'),
  ('a0000000-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000001', 'สัปดาห์ละ 2', 'count', 1, '{"kind":"times_per_week","n":2}', 1, '2025-01-01');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}', true);

-- 5 มี.ค. 2025 = พุธ (อดีต)
select is((select jsonb_array_length(e->'items') from jsonb_array_elements(public.get_month(2025, 3)) e where e->>'date' = '2025-03-05'), 1, 'พุธ: มีเฉพาะเควสระบุวัน');
select is((select e->'items'->0->>'title' from jsonb_array_elements(public.get_month(2025, 3)) e where e->>'date' = '2025-03-05'), 'ทุกพุธ', 'รายการคือเควสที่ระบุวัน');
select is((select jsonb_array_length(e->'items') from jsonb_array_elements(public.get_month(2025, 3)) e where e->>'date' = '2025-03-04'), 0, 'อังคาร: ไม่มีรายการ (daily ไม่แสดง)');
select is((select (e->>'quests_total')::int from jsonb_array_elements(public.get_month(2025, 3)) e where e->>'date' = '2025-03-05'), 2, 'quests_total ยังนับ daily + days');
select is((select (e->>'quests_total')::int from jsonb_array_elements(public.get_month(2025, 3)) e where e->>'date' = '2025-03-04'), 1, 'quests_total วันอื่นนับ daily');

select * from finish();
rollback;
