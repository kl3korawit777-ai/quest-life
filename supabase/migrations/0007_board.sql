-- 0007_board.sql  (Phase 7)
-- docs/backend.md §2.1 board_items, §2.2 (CRUD ตรง), trigger จำกัด 200 แถว (board_full)

create table public.board_items (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind        text not null check (kind in ('note', 'sticker')),
  text        text,
  color       text not null check (color in ('mint', 'butter', 'blush', 'lilac', 'peach', 'sky')),
  sticker_key text,
  x_pct       numeric(5,2) not null check (x_pct between 0 and 100),
  y_pct       numeric(5,2) not null check (y_pct between 0 and 100),
  rotation    numeric(5,2) not null default 0 check (rotation between -45 and 45),
  z           int not null default 0 check (z between 0 and 10000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint board_items_text_by_kind check (
    (kind = 'note' and text is not null and char_length(text) between 1 and 160)
    or (kind = 'sticker' and text is null)),
  constraint board_items_sticker_by_kind check (
    (kind = 'sticker' and sticker_key is not null and sticker_key in ('heart', 'star', 'spark', 'coin', 'leaf', 'tulip', 'cloud', 'done'))
    or (kind = 'note' and sticker_key is null))
);
create index board_items_user_idx on public.board_items (user_id);

create trigger board_items_touch_updated_at before update on public.board_items
  for each row execute function app_private.touch_updated_at();

-- จำกัด ≤ 200 แถวต่อผู้ใช้ (lock ต่อผู้ใช้กัน insert พร้อมกันทะลุเพดาน)
create or replace function app_private.board_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 0));
  if (select count(*) from public.board_items b where b.user_id = new.user_id) >= 200 then
    perform app_private.raise_error('board_full');
  end if;
  return new;
end;
$$;
revoke all on function app_private.board_limit() from public, anon, authenticated;
create trigger board_items_limit before insert on public.board_items
  for each row execute function app_private.board_limit();

alter table public.board_items enable row level security;
alter table public.board_items force row level security;
revoke all on public.board_items from public, anon, authenticated;
grant select, delete on public.board_items to authenticated;
grant insert (kind, text, color, sticker_key, x_pct, y_pct, rotation, z) on public.board_items to authenticated;
grant update (text, color, x_pct, y_pct, rotation, z) on public.board_items to authenticated;

create policy board_items_select on public.board_items for select to authenticated using (user_id = (select auth.uid()));
create policy board_items_insert on public.board_items for insert to authenticated with check (user_id = (select auth.uid()));
create policy board_items_update on public.board_items for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy board_items_delete on public.board_items for delete to authenticated using (user_id = (select auth.uid()));
