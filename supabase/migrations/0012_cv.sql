-- 0012_cv.sql  (Phase 10 — CV บันทึกรายสัปดาห์)
-- docs/backend.md §2.1 cv_areas, cv_entries, §2.2 (CRUD ตรง), trigger จำกัดจำนวน (cv_full)

create table public.cv_areas (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null check (char_length(btrim(name)) between 1 and 80),
  icon_key   text not null default 'target'
             check (icon_key in ('home', 'trend', 'book', 'activity', 'wallet', 'briefcase', 'users', 'target',
                                 'heart', 'star', 'code', 'globe', 'music', 'camera', 'cup', 'leaf')),
  color      text not null check (color ~ '^(c[1-8]|#[0-9A-Fa-f]{6})$'),
  goal       text not null default '' check (char_length(goal) <= 300),
  hidden     boolean not null default false,
  metrics    jsonb not null default '[]'
             check (jsonb_typeof(metrics) = 'array' and jsonb_array_length(metrics) <= 12 and char_length(metrics::text) <= 4000),
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, id)
);
create index cv_areas_user_idx on public.cv_areas (user_id, sort_order);

create table public.cv_entries (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  area_id       uuid not null,
  week_start    date not null check (extract(isodow from week_start) = 1 and week_start between date '2000-01-03' and date '2100-12-27'),
  title         text not null check (char_length(btrim(title)) between 1 and 200),
  note          text not null default '' check (char_length(note) <= 20000),
  metric_values jsonb not null default '{}'
                check (jsonb_typeof(metric_values) = 'object' and char_length(metric_values::text) <= 4000),
  tags          text[] not null default '{}'
                check (cardinality(tags) <= 20 and char_length(array_to_string(tags, ',')) <= 800),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  foreign key (user_id, area_id) references public.cv_areas (user_id, id) on delete cascade
);
create index cv_entries_user_week_idx on public.cv_entries (user_id, week_start);
create index cv_entries_area_idx on public.cv_entries (user_id, area_id);

create trigger cv_areas_touch_updated_at before update on public.cv_areas
  for each row execute function app_private.touch_updated_at();
create trigger cv_entries_touch_updated_at before update on public.cv_entries
  for each row execute function app_private.touch_updated_at();

-- จำกัด ด้าน ≤ 20 และบันทึก ≤ 5000 ต่อผู้ใช้ (lock ต่อผู้ใช้กัน insert พร้อมกันทะลุเพดาน)
create or replace function app_private.cv_areas_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('cv_areas:' || new.user_id::text, 0));
  if (select count(*) from public.cv_areas a where a.user_id = new.user_id) >= 20 then
    perform app_private.raise_error('cv_full');
  end if;
  return new;
end;
$$;
create or replace function app_private.cv_entries_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('cv_entries:' || new.user_id::text, 0));
  if (select count(*) from public.cv_entries e where e.user_id = new.user_id) >= 5000 then
    perform app_private.raise_error('cv_full');
  end if;
  return new;
end;
$$;
revoke all on function app_private.cv_areas_limit() from public, anon, authenticated;
revoke all on function app_private.cv_entries_limit() from public, anon, authenticated;
create trigger cv_areas_limit before insert on public.cv_areas
  for each row execute function app_private.cv_areas_limit();
create trigger cv_entries_limit before insert on public.cv_entries
  for each row execute function app_private.cv_entries_limit();

alter table public.cv_areas enable row level security;
alter table public.cv_areas force row level security;
alter table public.cv_entries enable row level security;
alter table public.cv_entries force row level security;
revoke all on public.cv_areas, public.cv_entries from public, anon, authenticated;
grant select, delete on public.cv_areas, public.cv_entries to authenticated;
grant insert (id, name, icon_key, color, goal, hidden, metrics, sort_order) on public.cv_areas to authenticated;
grant update (name, icon_key, color, goal, hidden, metrics, sort_order) on public.cv_areas to authenticated;
grant insert (id, area_id, week_start, title, note, metric_values, tags) on public.cv_entries to authenticated;
grant update (area_id, week_start, title, note, metric_values, tags) on public.cv_entries to authenticated;

create policy cv_areas_select on public.cv_areas for select to authenticated using (user_id = (select auth.uid()));
create policy cv_areas_insert on public.cv_areas for insert to authenticated with check (user_id = (select auth.uid()));
create policy cv_areas_update on public.cv_areas for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy cv_areas_delete on public.cv_areas for delete to authenticated using (user_id = (select auth.uid()));
create policy cv_entries_select on public.cv_entries for select to authenticated using (user_id = (select auth.uid()));
create policy cv_entries_insert on public.cv_entries for insert to authenticated with check (user_id = (select auth.uid()));
create policy cv_entries_update on public.cv_entries for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy cv_entries_delete on public.cv_entries for delete to authenticated using (user_id = (select auth.uid()));
