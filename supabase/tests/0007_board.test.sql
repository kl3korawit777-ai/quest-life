-- pgTAP: 0007_board (Phase 7)  รันด้วย `supabase test db`
begin;
select plan(30);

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
grant usage on schema tests to authenticated, anon;
grant execute on all functions in schema tests to authenticated, anon;

insert into auth.users (id, email) values (tests.ua(), 'alice@example.com'), (tests.ub(), 'bob@example.com');
select tests.as_user(tests.ua());

-- ผ่าน
select lives_ok($$insert into public.board_items (kind, text, color, x_pct, y_pct, rotation, z) values ('note', 'สู้ ๆ', 'mint', 10, 20, -3.5, 1)$$, 'โน้ตปกติ');
select lives_ok($$insert into public.board_items (kind, color, sticker_key, x_pct, y_pct) values ('sticker', 'mint', 'heart', 50, 50)$$, 'สติกเกอร์ปกติ');
select lives_ok($$insert into public.board_items (kind, text, color, x_pct, y_pct) values ('note', repeat('ก', 160), 'sky', 0, 100)$$, 'ข้อความ 160 ตัว ขอบ 0/100');

-- CHECK ทุกตัว
select throws_ok($$insert into public.board_items (kind, text, color, x_pct, y_pct) values ('note', '', 'mint', 1, 1)$$, '23514', null, 'ข้อความว่างไม่ได้');
select throws_ok($$insert into public.board_items (kind, text, color, x_pct, y_pct) values ('note', repeat('ก', 161), 'mint', 1, 1)$$, '23514', null, 'ข้อความ > 160 ไม่ได้');
select throws_ok($$insert into public.board_items (kind, color, x_pct, y_pct) values ('note', 'mint', 1, 1)$$, '23514', null, 'โน้ตไม่มีข้อความไม่ได้');
select throws_ok($$insert into public.board_items (kind, text, color, sticker_key, x_pct, y_pct) values ('note', 'a', 'mint', 'heart', 1, 1)$$, '23514', null, 'โน้ตมี sticker_key ไม่ได้');
select throws_ok($$insert into public.board_items (kind, text, color, sticker_key, x_pct, y_pct) values ('sticker', 'a', 'mint', 'heart', 1, 1)$$, '23514', null, 'สติกเกอร์มีข้อความไม่ได้');
select throws_ok($$insert into public.board_items (kind, color, x_pct, y_pct) values ('sticker', 'mint', 1, 1)$$, '23514', null, 'สติกเกอร์ไม่มี sticker_key ไม่ได้');
select throws_ok($$insert into public.board_items (kind, color, sticker_key, x_pct, y_pct) values ('sticker', 'mint', 'dragon', 1, 1)$$, '23514', null, 'sticker_key นอก 8 แบบไม่ได้');
select throws_ok($$insert into public.board_items (kind, text, color, x_pct, y_pct) values ('note', 'a', 'red', 1, 1)$$, '23514', null, 'สีนอก 6 แบบไม่ได้');
select throws_ok($$insert into public.board_items (kind, text, color, x_pct, y_pct) values ('note', 'a', 'mint', -1, 1)$$, '23514', null, 'x < 0 ไม่ได้');
select throws_ok($$insert into public.board_items (kind, text, color, x_pct, y_pct) values ('note', 'a', 'mint', 1, 100.5)$$, '23514', null, 'y > 100 ไม่ได้');
select throws_ok($$insert into public.board_items (kind, text, color, x_pct, y_pct, rotation) values ('note', 'a', 'mint', 1, 1, 46)$$, '23514', null, 'rotation > 45 ไม่ได้');
select throws_ok($$insert into public.board_items (kind, text, color, x_pct, y_pct, z) values ('note', 'a', 'mint', 1, 1, 10001)$$, '23514', null, 'z > 10000 ไม่ได้');
select throws_ok($$insert into public.board_items (kind, text, color, x_pct, y_pct, z) values ('note', 'a', 'mint', 1, 1, -1)$$, '23514', null, 'z < 0 ไม่ได้');

-- แก้ได้เฉพาะคอลัมน์ที่อนุญาต
select lives_ok($$update public.board_items set x_pct = 33.33, y_pct = 44, z = 9, color = 'sky' where kind = 'sticker'$$, 'ย้าย/เปลี่ยนสีได้');
select throws_ok($$update public.board_items set kind = 'note' where kind = 'sticker'$$, '42501', null, 'เปลี่ยน kind ไม่ได้');
select is((select x_pct from public.board_items where kind = 'sticker'), 33.33, 'บันทึกทศนิยม 2 ตำแหน่ง');

-- trigger 200 แถว: มีอยู่แล้ว 3 → เติมถึง 200 แล้วแถวที่ 201 ถูกปฏิเสธ
select tests.as_service();
insert into public.board_items (user_id, kind, text, color, x_pct, y_pct)
  select tests.ua(), 'note', 'n' || g, 'mint', 1, 1 from generate_series(1, 197) g;
select tests.as_user(tests.ua());
select is((select count(*)::int from public.board_items), 200, 'ครบ 200 แถว');
select throws_ok($$insert into public.board_items (kind, text, color, x_pct, y_pct) values ('note', 'เกิน', 'mint', 1, 1)$$, 'P0001', 'board_full', 'แถวที่ 201 → board_full');
select lives_ok($$delete from public.board_items where text = 'n1'$$, 'ลบได้');
select lives_ok($$insert into public.board_items (kind, text, color, x_pct, y_pct) values ('note', 'ใหม่', 'mint', 1, 1)$$, 'ลบแล้วเพิ่มได้อีก');

-- RLS สองผู้ใช้: bob เพิ่มได้อิสระ (เพดานต่อผู้ใช้) และไม่เห็น/แตะของ alice
select tests.as_user(tests.ub());
select lives_ok($$insert into public.board_items (kind, text, color, x_pct, y_pct) values ('note', 'ของบ๊อบ', 'peach', 5, 5)$$, 'bob เพิ่มได้แม้ alice เต็ม');
select is((select count(*)::int from public.board_items), 1, 'bob เห็นแค่ของตัวเอง');
with u as (update public.board_items set text = 'แฮ็ก' where user_id = tests.ua() returning 1)
select is((select count(*)::int from u), 0, 'bob แก้ของ alice ไม่ได้');
with d as (delete from public.board_items where user_id = tests.ua() returning 1)
select is((select count(*)::int from d), 0, 'bob ลบของ alice ไม่ได้');
select throws_ok($$insert into public.board_items (user_id, kind, text, color, x_pct, y_pct) values ('aaaaaaaa-0000-0000-0000-000000000001', 'note', 'ปลอม', 'mint', 1, 1)$$, '42501', null, 'bob สวม user_id ของ alice ไม่ได้');
select tests.as_user(tests.ua());
select is((select count(*)::int from public.board_items where text = 'ของบ๊อบ'), 0, 'alice ไม่เห็นของ bob');

-- anon
select tests.as_anon();
select throws_ok($$select * from public.board_items$$, '42501', null, 'anon อ่านไม่ได้');
select tests.as_service();

select * from finish();
rollback;
