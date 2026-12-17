-- 0010_app_links.sql  (Phase 9)
-- docs/backend.md §2.1 app_links, §2.2 (CRUD ตรง), trigger จำกัด 20 แถว (links_full)

create table public.app_links (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title      text not null check (char_length(btrim(title)) between 1 and 40),
  url        text not null check (char_length(url) <= 300 and url ~ '^https://[^[:space:]]+$'),
  icon_key   text not null default 'globe'
             check (icon_key in ('globe', 'chart', 'card', 'book', 'flask', 'code', 'star', 'heart')),
  color      text not null check (color ~ '^#[0-9A-Fa-f]{6}$'),
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, id)
);
create index app_links_user_idx on public.app_links (user_id, sort_order);

create trigger app_links_touch_updated_at before update on public.app_links
  for each row execute function app_private.touch_updated_at();

-- จำกัด ≤ 20 แถวต่อผู้ใช้ (lock ต่อผู้ใช้กัน insert พร้อมกันทะลุเพดาน)
create or replace function app_private.links_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 0));
  if (select count(*) from public.app_links a where a.user_id = new.user_id) >= 20 then
    perform app_private.raise_error('links_full');
  end if;
  return new;
end;
$$;
revoke all on function app_private.links_limit() from public, anon, authenticated;
create trigger app_links_limit before insert on public.app_links
  for each row execute function app_private.links_limit();

alter table public.app_links enable row level security;
alter table public.app_links force row level security;
revoke all on public.app_links from public, anon, authenticated;
grant select, delete on public.app_links to authenticated;
grant insert (title, url, icon_key, color, sort_order) on public.app_links to authenticated;
grant update (title, url, icon_key, color, sort_order) on public.app_links to authenticated;

create policy app_links_select on public.app_links for select to authenticated using (user_id = (select auth.uid()));
create policy app_links_insert on public.app_links for insert to authenticated with check (user_id = (select auth.uid()));
create policy app_links_update on public.app_links for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy app_links_delete on public.app_links for delete to authenticated using (user_id = (select auth.uid()));
