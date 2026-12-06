-- pgTAP: 0001_foundation (Phase 0)  รันด้วย `supabase test db`
begin;
select plan(61);

-- ---- helper สลับผู้ใช้ (อยู่ใน transaction นี้ แล้ว rollback ท้ายไฟล์) ----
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

-- ---- ผู้ใช้ทดสอบ ----
insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'alice@example.com'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'bob@example.com'),
  ('cccccccc-0000-0000-0000-000000000003', '@nolocal.test');

-- =========================================================================
-- 1) Trigger สมัครสมาชิก → profile
-- =========================================================================
select is((select count(*)::int from public.profiles
           where user_id in ('aaaaaaaa-0000-0000-0000-000000000001','bbbbbbbb-0000-0000-0000-000000000002')),
          2, 'trigger สร้าง profile ให้ทุกบัญชีใหม่');
select is((select display_name from public.profiles where user_id = 'aaaaaaaa-0000-0000-0000-000000000001'),
          'alice', 'display_name = ส่วนหน้า @ ของอีเมล');
select is((select display_name from public.profiles where user_id = 'cccccccc-0000-0000-0000-000000000003'),
          'user', 'อีเมลไม่มีส่วนหน้า @ → ใช้ "user"');
select is((select settings->>'day_start' from public.profiles where user_id = 'aaaaaaaa-0000-0000-0000-000000000001'),
          '04:00', 'day_start เริ่มต้น 04:00');
select is((select settings->'difficulty_coins'->>'hard' from public.profiles where user_id = 'aaaaaaaa-0000-0000-0000-000000000001'),
          '20', 'preset ความยากเริ่มต้น hard = 20');
select ok(public.is_valid_settings((select settings from public.profiles where user_id = 'aaaaaaaa-0000-0000-0000-000000000001')),
          'settings เริ่มต้นผ่านการตรวจ');

-- =========================================================================
-- 2) is_valid_settings
-- =========================================================================
create temp table _s as select settings as s from public.profiles where user_id = 'aaaaaaaa-0000-0000-0000-000000000001';
select ok(not public.is_valid_settings(null), 'null ไม่ผ่าน');
select ok(not public.is_valid_settings('[]'::jsonb), 'ไม่ใช่ object ไม่ผ่าน');
select ok(not public.is_valid_settings((select s - 'theme' from _s)), 'ขาดคีย์ไม่ผ่าน');
select ok(not public.is_valid_settings((select s || '{"extra":1}' from _s)), 'คีย์เกินไม่ผ่าน');
select ok(not public.is_valid_settings((select s || '{"theme":"neon"}' from _s)), 'theme ผิดไม่ผ่าน');
select ok(not public.is_valid_settings((select s || '{"accent":"blue"}' from _s)), 'accent ผิดรูปไม่ผ่าน');
select ok(not public.is_valid_settings((select s || '{"glass_opacity":1.5}' from _s)), 'glass_opacity > 1 ไม่ผ่าน');
select ok(not public.is_valid_settings((select s || '{"glass_opacity":"0.5"}' from _s)), 'glass_opacity เป็นสตริงไม่ผ่าน (ไม่ throw)');
select ok(not public.is_valid_settings((select s || '{"day_start":"03:00"}' from _s)), 'day_start นอกรายการไม่ผ่าน');
select ok(not public.is_valid_settings((select s || '{"refund_on_untick":"yes"}' from _s)), 'refund_on_untick ไม่ใช่ bool ไม่ผ่าน');
select ok(not public.is_valid_settings((select s || '{"difficulty_coins":{"easy":5,"mid":10}}' from _s)), 'difficulty_coins ขาด hard ไม่ผ่าน');
select ok(not public.is_valid_settings((select s || '{"difficulty_coins":{"easy":5,"mid":10,"hard":1.5}}' from _s)), 'difficulty_coins ไม่ใช่จำนวนเต็มไม่ผ่าน');
select ok(not public.is_valid_settings((select s || '{"difficulty_coins":{"easy":5,"mid":10,"hard":1001}}' from _s)), 'difficulty_coins > 1000 ไม่ผ่าน');

-- =========================================================================
-- 3) RLS / สิทธิ์ของ profiles
-- =========================================================================
select tests.as_user('bbbbbbbb-0000-0000-0000-000000000002');
select is((select count(*)::int from public.profiles), 1, 'B เห็นเฉพาะ profile ตัวเอง');
select is((select count(*)::int from public.profiles where user_id = 'aaaaaaaa-0000-0000-0000-000000000001'),
          0, 'B ไม่เห็น profile ของ A');
with u as (update public.profiles set display_name = 'hacked'
           where user_id = 'aaaaaaaa-0000-0000-0000-000000000001' returning 1)
select is((select count(*)::int from u), 0, 'B แก้ profile ของ A ไม่ได้ (0 แถว)');
select lives_ok($$update public.profiles set display_name = 'bobby' where user_id = 'bbbbbbbb-0000-0000-0000-000000000002'$$,
                'B แก้ display_name ของตัวเองได้');
select throws_ok($$update public.profiles set settings = settings || '{"theme":"neon"}'$$,
                 '23514', null, 'settings ผิดรูปถูกปฏิเสธโดย CHECK');
select throws_ok($$update public.profiles set user_id = 'aaaaaaaa-0000-0000-0000-000000000001'$$,
                 '42501', null, 'แก้ user_id ไม่ได้ (column GRANT)');
select throws_ok($$insert into public.profiles (user_id, display_name) values (gen_random_uuid(), 'x')$$,
                 '42501', null, 'client INSERT profile ไม่ได้');
select throws_ok($$delete from public.profiles$$, '42501', null, 'client DELETE profile ไม่ได้');

select tests.as_anon();
select throws_ok($$select * from public.profiles$$, '42501', null, 'anon อ่าน profiles ไม่ได้');
select throws_ok($$select public.period_day_pure(now(), time '04:00')$$, '42501', null, 'anon เรียกฟังก์ชัน period ไม่ได้');
select tests.as_service();

-- updated_at ถูก trigger แตะ (now() คงที่ใน transaction จึงตั้งค่าเก่าก่อนแล้วดูว่าถูกเขียนทับ)
update public.profiles set updated_at = timestamptz '2000-01-01' where user_id = 'bbbbbbbb-0000-0000-0000-000000000002';
select ok((select updated_at > timestamptz '2000-01-01' from public.profiles where user_id = 'bbbbbbbb-0000-0000-0000-000000000002'),
          'updated_at เปลี่ยนหลังแก้ไข');

-- =========================================================================
-- 4) period_day_pure / period_key_pure — ตาราง 4.2 ของเอกสาร
-- =========================================================================
select is(public.period_day_pure('2026-12-07 01:30+07', time '04:00'), date '2026-12-06', 'จ. 01:30 / 04:00 → อา.');
select is(public.period_day_pure('2026-12-07 03:59+07', time '04:00'), date '2026-12-06', 'จ. 03:59 / 04:00 → อา.');
select is(public.period_day_pure('2026-12-07 04:00+07', time '04:00'), date '2026-12-07', 'จ. 04:00 / 04:00 → จ. (ขอบล่าง)');
select is(public.period_day_pure('2026-12-07 01:30+07', time '00:00'), date '2026-12-07', 'จ. 01:30 / 00:00 → จ.');
select is(public.period_day_pure('2026-12-08 01:30+07', time '02:00'), date '2026-12-07', 'อ. 01:30 / 02:00 → จ.');
select is(public.period_day_pure('2026-12-06 21:30+00', time '04:00'), date '2026-12-07', 'UTC 21:30 = ไทย 04:30 → นับเป็นวันใหม่ (แปลงเขตเวลาถูก)');

-- =========================================================================
-- 5) period_key_pure
-- =========================================================================
select is(public.period_key_pure(date '2026-12-06', 'daily'), '2026-12-06', 'daily key');
select is(public.period_key_pure(date '2026-12-06', 'days'), '2026-12-06', 'days key');
select is(public.period_key_pure(date '2026-12-06', 'times_per_week'), '2026-W49', 'อา. 2026-12-06 → W49');
select is(public.period_key_pure(date '2026-12-07', 'times_per_week'), '2026-W50', 'จ. 2026-12-07 → W50');
select is(public.period_key_pure(public.period_day_pure('2026-12-07 02:00+07', time '04:00'), 'times_per_week'),
          '2026-W49', 'ตีสองคืนวันอาทิตย์ยังเป็นสัปดาห์เดิม');
select is(public.period_key_pure(date '2026-12-31', 'times_per_week'), '2026-W53', '2026-12-31 → W53');
select is(public.period_key_pure(date '2027-01-01', 'times_per_week'), '2026-W53', '2027-01-01 → 2026-W53 (IYYY ไม่ใช่ YYYY)');
select is(public.period_key_pure(date '2027-01-04', 'times_per_week'), '2027-W01', '2027-01-04 → W01');
select is(public.period_key_pure(date '2025-12-29', 'times_per_week'), '2026-W01', '2025-12-29 → 2026-W01');
select throws_ok($$select public.period_key_pure(date '2026-12-06', 'weekly')$$, 'P0001', 'invalid_input', 'kind ผิด → invalid_input');

-- =========================================================================
-- 6) period_day / period_key ที่อ่าน profile
-- =========================================================================
select is(public.period_day('bbbbbbbb-0000-0000-0000-000000000002', '2026-12-07 01:30+07'), date '2026-12-06',
          'period_day อ่าน day_start เริ่มต้น 04:00 ของผู้ใช้');
update public.profiles set settings = settings || '{"day_start":"00:00"}'
 where user_id = 'bbbbbbbb-0000-0000-0000-000000000002';
select is(public.period_day('bbbbbbbb-0000-0000-0000-000000000002', '2026-12-07 01:30+07'), date '2026-12-07',
          'เปลี่ยน day_start เป็น 00:00 → วันตามตัวตั้งค่า');
select is(public.period_day(gen_random_uuid(), '2026-12-07 01:30+07'), date '2026-12-06',
          'ไม่มี profile → ใช้ 04:00');
select is(public.period_key('bbbbbbbb-0000-0000-0000-000000000002', '2026-12-07 01:30+07', 'times_per_week'),
          '2026-W50', 'period_key = pure(period_day(...))');

-- =========================================================================
-- 7) period_bounds
-- =========================================================================
select results_eq($$select * from public.period_bounds(date '2026-12-09', 'daily')$$,
                  $$values (date '2026-12-09', date '2026-12-09')$$, 'daily bounds = วันเดียว');
select results_eq($$select * from public.period_bounds(date '2026-12-06', 'times_per_week')$$,
                  $$values (date '2026-11-30', date '2026-12-06')$$, 'อาทิตย์ → จันทร์..อาทิตย์เดิม');
select results_eq($$select * from public.period_bounds(date '2026-12-07', 'times_per_week')$$,
                  $$values (date '2026-12-07', date '2026-12-13')$$, 'จันทร์ → เริ่มสัปดาห์ใหม่');
select results_eq($$select * from public.period_bounds(date '2027-01-01', 'times_per_week')$$,
                  $$values (date '2026-12-28', date '2027-01-03')$$, 'ข้ามปี');
select throws_ok($$select * from public.period_bounds(date '2026-12-06', 'x')$$, 'P0001', 'invalid_input', 'kind ผิด → invalid_input');

-- =========================================================================
-- 8) error helper / search_path ของฟังก์ชัน
-- =========================================================================
select throws_ok($$select app_private.raise_error('not_found')$$, 'P0001', 'not_found', 'raise_error ใช้รหัสเป็น MESSAGE');
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname in ('public', 'app_private')
             and p.prokind = 'f'
             and not ('search_path=""' = any (coalesce(p.proconfig, '{}')))),
          0, 'ทุกฟังก์ชันใน public/app_private มี search_path = ''''');
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.prokind = 'f'
           group by p.proname having count(*) > 1 limit 1),
          null, 'ไม่มีชื่อฟังก์ชันซ้ำใน public (กัน overload / PGRST203)');
select ok(not has_function_privilege('anon', 'app_private.raise_error(text, jsonb)', 'execute'),
          'anon เรียก helper ใน app_private ไม่ได้');

-- =========================================================================
-- 9) FORCE RLS + SECURITY DEFINER (docs/backend.md §7 / §11 ข้อ 9)
-- =========================================================================
create function tests.definer_profile_count() returns int language sql security definer set search_path = ''
  as $$ select count(*)::int from public.profiles $$;
grant execute on function tests.definer_profile_count() to authenticated;
select tests.as_user('bbbbbbbb-0000-0000-0000-000000000002');
select is((select count(*)::int from public.profiles), 1, 'INVOKER: authenticated เห็นเฉพาะแถวของตัวเองใต้ FORCE RLS');
select is(tests.definer_profile_count(), 3, 'DEFINER (owner postgres) ข้าม RLS ได้แม้ FORCE → อ่านครบ 3 แถว (owner มี BYPASSRLS)');
select tests.as_service();

select * from finish();
rollback;
