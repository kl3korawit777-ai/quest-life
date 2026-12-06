# Phase 1 — หมวดหมู่ + งาน (To-do) + Ledger Coins

อ่าน `CLAUDE.md` แล้วอ่าน `docs/backend.md` หัวข้อ 0, 2.1 (categories, tasks, ledger, request_log), 2.2, 3, 5.0, 5.1, 5.6 (`get_today`, `check_ledger`), 6, 8, 10 (แถว 0002), 11 และดีไซน์ `docs/design/Main.dc.html` (ส่วน "งานที่ต้องทำ" และแผง Coins), `docs/design/Settings.dc.html` (ส่วน "หมวดหมู่")
ทำ **Phase 1 เท่านั้น** แล้วหยุดรายงาน

## Step 1.1 — Migration `0002_tasks_ledger.sql` (Size: M)
ตาม `docs/backend.md` ทุกข้อ:
- `categories`, `tasks`, `ledger` (+ trigger append-only และ `app.allow_ledger_delete`), `request_log` (มี `args_hash`)
- helpers ใน `app_private`: `lock_user`, `begin_request` / `finish_request` (ตรวจ/บันทึก `request_log` ตาม §5.0 ข้อ 3 และ 5 รวม `args_hash` = md5 ของ args jsonb), `award`, `reverse_latest`, `balance`
- RPC: `complete_task(p_task_id uuid, p_request_id uuid)`, `uncomplete_task(p_task_id uuid, p_request_id uuid)` (+ เวอร์ชัน `_at` ใน `app_private` สำหรับ test)
- `get_today(p_at timestamptz default now()) returns jsonb` — **signature นี้ล็อกแล้ว** เวอร์ชันนี้คืน `{day, server_now, balance, today_gain, tasks:{open, done_today}}` (phase ถัดไปเพิ่ม key ด้วย `CREATE OR REPLACE` signature เดิม) · `tasks.open` = ยังไม่เสร็จ และ (`due_date` ว่าง หรือ ≤ วันนี้ + 1) เรียงตาม due_date แล้ว created_at
- `check_ledger()` v1 (C2–C5, C8, C10)
- `supabase/tests/0002_tasks_ledger.test.sql`: ทุกข้อในแถว 0002 ของ §10 + ข้อ 5–8 ของ §11 ที่เกี่ยวกับ task
- `npm run db:reset && npm run db:test` ผ่าน แล้ว `npm run db:types`

## Step 1.2 — หมวดหมู่ใน UI (Size: S)
- `features/settings/CategoriesSection.tsx` ตามส่วน "หมวดหมู่" ใน `Settings.dc.html`: รายการ (จุดสี, ชื่อ, จำนวนงานที่ยังไม่เสร็จ), เพิ่มหมวด (ชื่อ + เลือกสีจาก 6 สีในดีไซน์), ปุ่มลบ = ตั้ง `archived_at` (ถามยืนยันด้วย `Dialog`: "ซ่อนหมวดนี้? งานและเควสเดิมยังอยู่")
- วางไว้ในหน้า `/settings` (ส่วนอื่นของหน้าตั้งค่ายังเป็น "เร็ว ๆ นี้" จนถึง Phase 6)
- ผู้ใช้ใหม่ยังไม่มีหมวด: แสดงคำชวน "เพิ่มหมวดแรก เช่น ชีววิทยา" และปุ่มเพิ่มหมวดตัวอย่าง 5 หมวด (ชื่อ/สีตาม `CLAUDE.md` ข้อ 5) ด้วยการ INSERT ตรง

## Step 1.3 — หน้าวันนี้: งาน + Coins (Size: M)
ตามดีไซน์ `Main.dc.html`:
- หัวหน้า: วันที่ไทยจาก `get_today.day` (ไม่ใช่นาฬิกาเครื่อง) — แถบความคืบหน้าเควสยังไม่ต้องมี (Phase 2)
- แผง "งานที่ต้องทำ": ช่องพิมพ์ + ปุ่ม "เพิ่มงาน" (INSERT ตรง: title, difficulty = mid, coins = ค่า mid จาก settings, category ว่าง) + ปุ่มเปิดฟอร์มละเอียด (`Dialog`): ชื่อ, หมวด, วันครบกำหนด, เวลา, ความยาก (ง่าย/ปานกลาง/ยาก → เติม Coins จาก `settings.difficulty_coins` แก้ได้), โน้ต
- แต่ละงาน: ช่องติ๊ก (เรียก `complete_task` / `uncomplete_task`), ชื่อ (ขีดฆ่าเมื่อเสร็จ), ป้ายวันครบกำหนด (วันนี้/พรุ่งนี้ = สีอำพันเข้ม `#9A5B12`, เลยกำหนด = `--danger`), Coins; เมนูแก้ไข/ลบ (ลบงานที่เสร็จแล้ว: Dialog บอกว่า "Coins ที่ได้ไปแล้วยังอยู่")
- งานที่ทำเสร็จวันนี้ (`done_today`) แสดงต่อท้ายแบบขีดฆ่า ยกเลิกติ๊กได้
- แผง Coins (คอลัมน์ขวา): ยอด `balance` ตัวเลขใหญ่ Bricolage 64px, "วันนี้ได้มา +X" จาก `today_gain`, `CoinFloat` เมื่อ RPC คืน `coins_delta`; ยอดติดลบแสดงเป็น "−12" สี `--danger`
- `features/today/useToday.ts` = `useQuery(['today'], get_today)`; ทุก mutation invalidate `['today']`

## Step 1.4 — ทดสอบฝั่ง client (Size: S)
- vitest: `errors.ts` มีข้อความครบทุกรหัสที่ migration ใช้ (อ่านรายชื่อรหัสจากไฟล์ migration ด้วย regex `raise_error('...')` แล้วเทียบ), `callRpc` ใช้ request_id เดิมตอน retry
- ทดสอบมือ (เขียนผลในรายงาน): ติ๊ก → Coins ขึ้น → ยกเลิกติ๊ก → Coins กลับ; เปิดสองแท็บ ติ๊กงานเดียวกันพร้อมกัน → ได้ Coins ครั้งเดียว; ตัดเน็ต (DevTools offline) แล้วกด → retry ได้ผลครั้งเดียว

## Definition of done
- `npm run build`, `npm run test`, `npm run db:test` ผ่าน · `select * from check_ledger()` บน local หลังทดสอบมือ = violations 0 ทุกแถว
- อัปเดต Progress ใน `docs/plan.md` · รายงานตาม `CLAUDE.md` ข้อ 8 พร้อมบอกผู้ใช้ให้ **สำรองข้อมูลครั้งแรก** แล้วค่อย `npx supabase db push` (ตาม `docs/SETUP.md` ข้อ 8) · หยุด ห้ามเริ่ม Phase 2
