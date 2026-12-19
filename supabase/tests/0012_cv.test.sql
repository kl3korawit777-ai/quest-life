-- pgTAP: 0012_cv (Phase 10)  รันด้วย `supabase test db`
begin;
select plan(25);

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
grant usage on schema tests to authenticated, anon;
grant execute on all functions in schema tests to authenticated, anon;

insert into auth.users (id, email) values (tests.ua(), 'alice@example.com'), (tests.ub(), 'bob@example.com');
select tests.as_user(tests.ua());

-- ด้าน
select lives_ok($$insert into public.cv_areas (id, name, icon_key, color, metrics) values ('c0000000-0000-0000-0000-000000000001', 'การเงิน', 'wallet', 'c5', '[{"id":"in","label":"รายรับ","unit":"บาท","agg":"sum"}]')$$, 'ด้านปกติ');
select lives_ok($$insert into public.cv_areas (name, color) values ('สี hex', '#7A8699')$$, 'สี hex ผ่าน');
select throws_ok($$insert into public.cv_areas (name, color) values ('', 'c1')$$, '23514', null, 'ชื่อว่างไม่ได้');
select throws_ok($$insert into public.cv_areas (name, color) values ('a', 'c9')$$, '23514', null, 'สีนอกชุดไม่ได้');
select throws_ok($$insert into public.cv_areas (name, color, icon_key) values ('a', 'c1', 'dragon')$$, '23514', null, 'ไอคอนนอกชุดไม่ได้');
select throws_ok($$insert into public.cv_areas (name, color, metrics) values ('a', 'c1', '{"x":1}')$$, '23514', null, 'metrics ต้องเป็น array');
select throws_ok($$insert into public.cv_areas (name, color, goal) values ('a', 'c1', repeat('ก', 301))$$, '23514', null, 'goal > 300 ไม่ได้');

-- บันทึก
select lives_ok($$insert into public.cv_entries (id, area_id, week_start, title, metric_values, tags) values ('e0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', '2026-12-14', 'เงินเดือน', '{"in": 5000}', '{งาน,เงิน}')$$, 'บันทึกปกติ (จันทร์)');
select throws_ok($$insert into public.cv_entries (area_id, week_start, title) values ('c0000000-0000-0000-0000-000000000001', '2026-12-17', 'พฤหัส')$$, '23514', null, 'week_start ต้องเป็นวันจันทร์');
select throws_ok($$insert into public.cv_entries (area_id, week_start, title) values ('c0000000-0000-0000-0000-000000000001', '2026-12-14', '  ')$$, '23514', null, 'หัวข้อว่างไม่ได้');
select throws_ok($$insert into public.cv_entries (area_id, week_start, title, note) values ('c0000000-0000-0000-0000-000000000001', '2026-12-14', 'a', repeat('ก', 20001))$$, '23514', null, 'โน้ต > 20000 ไม่ได้');
select throws_ok($$insert into public.cv_entries (area_id, week_start, title, metric_values) values ('c0000000-0000-0000-0000-000000000001', '2026-12-14', 'a', '[1]')$$, '23514', null, 'values ต้องเป็น object');
select throws_ok($$insert into public.cv_entries (area_id, week_start, title, tags) values ('c0000000-0000-0000-0000-000000000001', '2026-12-14', 'a', array_fill('x'::text, array[21]))$$, '23514', null, 'แท็ก > 20 ไม่ได้');
select throws_ok($$insert into public.cv_entries (area_id, week_start, title) values ('c0000000-0000-0000-0000-0000000000ff', '2026-12-14', 'a')$$, '23503', null, 'ด้านไม่มีอยู่ไม่ได้');
select lives_ok($$update public.cv_entries set title = 'แก้', week_start = '2026-12-21' where id = 'e0000000-0000-0000-0000-000000000001'$$, 'แก้บันทึกได้');
select throws_ok($$update public.cv_entries set user_id = tests.ub()$$, '42501', null, 'แก้ user_id ไม่ได้');

-- เพดาน 5000 บันทึก (มี 1 → เติมถึง 5000)
select tests.as_service();
insert into public.cv_entries (user_id, area_id, week_start, title)
  select tests.ua(), 'c0000000-0000-0000-0000-000000000001', '2026-12-14', 'n' || g from generate_series(1, 4999) g;
select tests.as_user(tests.ua());
select throws_ok($$insert into public.cv_entries (area_id, week_start, title) values ('c0000000-0000-0000-0000-000000000001', '2026-12-14', 'เกิน')$$, 'P0001', 'cv_full', 'บันทึกที่ 5001 → cv_full');

-- เพดาน 20 ด้าน (มี 2 → เติมอีก 18)
select tests.as_service();
insert into public.cv_areas (user_id, name, color) select tests.ua(), 'd' || g, 'c1' from generate_series(1, 18) g;
select tests.as_user(tests.ua());
select throws_ok($$insert into public.cv_areas (name, color) values ('เกิน', 'c1')$$, 'P0001', 'cv_full', 'ด้านที่ 21 → cv_full');

-- ลบด้าน → บันทึกหายตาม (cascade)
select lives_ok($$delete from public.cv_areas where id = 'c0000000-0000-0000-0000-000000000001'$$, 'ลบด้านได้');
select is((select count(*)::int from public.cv_entries), 0, 'บันทึกของด้านที่ลบหายไปด้วย');

-- RLS สองผู้ใช้
select tests.as_user(tests.ub());
select is((select count(*)::int from public.cv_areas), 0, 'bob ไม่เห็นด้านของ alice');
select throws_ok($$insert into public.cv_areas (user_id, name, color) values ('aaaaaaaa-0000-0000-0000-000000000001', 'ปลอม', 'c1')$$, '42501', null, 'bob สวม user_id ของ alice ไม่ได้');
with d as (delete from public.cv_areas where user_id = tests.ua() returning 1)
select is((select count(*)::int from d), 0, 'bob ลบของ alice ไม่ได้');

-- anon
select tests.as_anon();
select throws_ok($$select * from public.cv_entries$$, '42501', null, 'anon อ่านไม่ได้');
select throws_ok($$insert into public.cv_areas (name, color) values ('a', 'c1')$$, '42501', null, 'anon เพิ่มไม่ได้');
select tests.as_service();

select * from finish();
rollback;
