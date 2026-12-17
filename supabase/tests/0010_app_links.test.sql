-- pgTAP: 0010_app_links (Phase 9)  รันด้วย `supabase test db`
begin;
select plan(23);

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

select lives_ok($$insert into public.app_links (title, url, color) values ('พอร์ตหุ้น', 'https://example.com/x', '#3F8FC4')$$, 'https ผ่าน');

select throws_ok($$insert into public.app_links (title, url, color) values ('a', 'http://example.com', '#000000')$$, '23514', null, 'http ไม่ได้');
select throws_ok($$insert into public.app_links (title, url, color) values ('a', 'javascript:alert(1)', '#000000')$$, '23514', null, 'javascript: ไม่ได้');
select throws_ok($$insert into public.app_links (title, url, color) values ('a', 'https://exa mple.com', '#000000')$$, '23514', null, 'มีช่องว่างไม่ได้');
select throws_ok($$insert into public.app_links (title, url, color) values ('a', 'https://' || repeat('a', 293), '#000000')$$, '23514', null, 'url ยาว 301 ไม่ได้');
select lives_ok($$insert into public.app_links (title, url, color) values ('ยาว', 'https://' || repeat('a', 292), '#000000')$$, 'url ยาว 300 ผ่าน');
select throws_ok($$insert into public.app_links (title, url, color) values ('   ', 'https://a.co', '#000000')$$, '23514', null, 'ชื่อว่างไม่ได้');
select throws_ok($$insert into public.app_links (title, url, color) values (repeat('ก', 41), 'https://a.co', '#000000')$$, '23514', null, 'ชื่อ > 40 ไม่ได้');
select throws_ok($$insert into public.app_links (title, url, color, icon_key) values ('a', 'https://a.co', '#000000', 'dragon')$$, '23514', null, 'icon นอกชุดไม่ได้');
select throws_ok($$insert into public.app_links (title, url, color) values ('a', 'https://a.co', 'red')$$, '23514', null, 'สีไม่ใช่ hex ไม่ได้');

select lives_ok($$update public.app_links set title = 'พอร์ต', url = 'https://example.com/y', icon_key = 'chart', color = '#2E8C86', sort_order = 3 where title = 'พอร์ตหุ้น'$$, 'แก้คอลัมน์ที่อนุญาตได้');
select throws_ok($$update public.app_links set created_at = now()$$, '42501', null, 'แก้ created_at ไม่ได้');

-- เพดาน 20: มีอยู่ 2 → เติมอีก 18
select tests.as_service();
insert into public.app_links (user_id, title, url, color)
  select tests.ua(), 'n' || g, 'https://a.co', '#000000' from generate_series(1, 18) g;
select tests.as_user(tests.ua());
select is((select count(*)::int from public.app_links), 20, 'ครบ 20 แถว');
select throws_ok($$insert into public.app_links (title, url, color) values ('เกิน', 'https://a.co', '#000000')$$, 'P0001', 'links_full', 'แถวที่ 21 → links_full');
select lives_ok($$delete from public.app_links where title = 'n1'$$, 'ลบได้');

-- RLS สองผู้ใช้
select tests.as_user(tests.ub());
select lives_ok($$insert into public.app_links (title, url, color) values ('ของบ๊อบ', 'https://b.co', '#000000')$$, 'bob เพิ่มได้');
select is((select count(*)::int from public.app_links), 1, 'bob เห็นแค่ของตัวเอง');
with u as (update public.app_links set title = 'แฮ็ก' where user_id = tests.ua() returning 1)
select is((select count(*)::int from u), 0, 'bob แก้ของ alice ไม่ได้');
with d as (delete from public.app_links where user_id = tests.ua() returning 1)
select is((select count(*)::int from d), 0, 'bob ลบของ alice ไม่ได้');
select throws_ok($$insert into public.app_links (user_id, title, url, color) values ('aaaaaaaa-0000-0000-0000-000000000001', 'ปลอม', 'https://a.co', '#000000')$$, '42501', null, 'bob สวม user_id ของ alice ไม่ได้');

-- anon
select tests.as_anon();
select throws_ok($$select * from public.app_links$$, '42501', null, 'anon อ่านไม่ได้');
select throws_ok($$insert into public.app_links (title, url, color) values ('a', 'https://a.co', '#000000')$$, '42501', null, 'anon เพิ่มไม่ได้');
select throws_ok($$delete from public.app_links$$, '42501', null, 'anon ลบไม่ได้');
select tests.as_service();

select * from finish();
rollback;
