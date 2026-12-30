-- pgTAP: 0016_obsidian  รันด้วย `supabase test db`
begin;
select plan(6);

create schema if not exists tests;
create or replace function tests.as_user(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', p_uid::text, true);
  set local role authenticated;
end $$;
create or replace function tests.ua() returns uuid language sql as $$ select 'aaaaaaaa-0000-0000-0000-000000000001'::uuid $$;
grant usage on schema tests to authenticated, service_role;
grant execute on all functions in schema tests to authenticated, service_role;

insert into auth.users (id, email) values (tests.ua(), 'alice@example.com');
insert into public.ai_reports (user_id, day, summary) values (tests.ua(), '2027-01-01', 's');
create temp table tok (source text, t text);
grant all on tok to authenticated, service_role;

select tests.as_user(tests.ua());
select lives_ok($$insert into tok select 'obsidian', public.create_ingest_token('obsidian')$$, 'สร้าง token obsidian');
select lives_ok($$insert into tok select 'gmail', public.create_ingest_token('gmail')$$, 'gmail ยังใช้ได้');
select throws_ok($$select public.export_reports('x')$$, '42501', null, 'client เรียก export_reports ไม่ได้');
reset role;

set local role service_role;
select is((select jsonb_array_length(public.export_reports((select t from tok where source = 'obsidian')))), 1, 'อ่านรายงานได้');
select throws_ok($$select public.export_reports((select t from tok where source = 'gmail'))$$, 'P0001', 'unauthenticated', 'token gmail อ่านรายงานไม่ได้');
select throws_ok($$select public.ingest_mail((select t from tok where source = 'obsidian'), '[]')$$, 'P0001', 'unauthenticated', 'token obsidian ส่งอีเมลไม่ได้');
reset role;

select * from finish();
rollback;
