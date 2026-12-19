-- pgTAP: 0011_app_links_html  รันด้วย `supabase test db`
begin;
select plan(10);

create schema if not exists tests;
create or replace function tests.as_user(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', p_uid::text, true);
  set local role authenticated;
end $$;
create or replace function tests.ua() returns uuid language sql as $$ select 'aaaaaaaa-0000-0000-0000-000000000001'::uuid $$;
grant usage on schema tests to authenticated;
grant execute on all functions in schema tests to authenticated;

insert into auth.users (id, email) values (tests.ua(), 'alice@example.com');
select tests.as_user(tests.ua());

select lives_ok($$insert into public.app_links (title, url, color) values ('a', 'apps/port.html', '#000000')$$, 'apps/port.html ผ่าน');
select lives_ok($$insert into public.app_links (title, url, color) values ('b', 'apps/my-app_2.v1.html', '#000000')$$, 'ชื่อมี - _ . ผ่าน');
select lives_ok($$insert into public.app_links (title, url, color) values ('c', 'https://example.com/x.html', '#000000')$$, 'https ยังผ่าน');
select throws_ok($$insert into public.app_links (title, url, color) values ('d', 'file:///C:/x.html', '#000000')$$, '23514', null, 'file: ไม่ได้');
select throws_ok($$insert into public.app_links (title, url, color) values ('d', 'apps/../x.html', '#000000')$$, '23514', null, 'มี .. ไม่ได้');
select throws_ok($$insert into public.app_links (title, url, color) values ('d', 'apps/a/b.html', '#000000')$$, '23514', null, 'โฟลเดอร์ย่อยไม่ได้');
select throws_ok($$insert into public.app_links (title, url, color) values ('d', '/apps/a.html', '#000000')$$, '23514', null, 'ขึ้นต้น / ไม่ได้');
select throws_ok($$insert into public.app_links (title, url, color) values ('d', 'apps/a.js', '#000000')$$, '23514', null, 'ไม่ใช่ .html ไม่ได้');
select throws_ok($$insert into public.app_links (title, url, color) values ('d', 'apps/a b.html', '#000000')$$, '23514', null, 'ช่องว่างไม่ได้');
select throws_ok($$insert into public.app_links (title, url, color) values ('d', 'http://example.com', '#000000')$$, '23514', null, 'http ยังไม่ได้');

select * from finish();
rollback;
