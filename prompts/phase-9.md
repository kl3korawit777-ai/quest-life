# Phase 9 — แอปของฉัน (ทางเชื่อมไปเว็บแอปอื่น)

อ่าน `CLAUDE.md` แล้วอ่าน `docs/plan.md` Phase 9 + decision log แถว "แอปของฉัน", `docs/backend.md` §2.1 (**app_links**), §2.2, §10 (แถว 0010) และดูโค้ดปัจจุบัน `src/components/layout/AppShell.tsx`, `src/features/settings/SettingsPage.tsx`, `src/features/settings/CategoriesSection.tsx` (ใช้เป็นแบบของฟอร์ม/รายการ/สี)
ทำ **Phase 9 เท่านั้น** แล้วหยุดรายงาน · ไม่มีไฟล์ดีไซน์ของฟีเจอร์นี้ ให้ทำตามสเปกข้างล่างด้วยส่วนประกอบและสไตล์ที่มีอยู่แล้ว (glass, pane, Button, Field, Dialog, Icon)

## Step 9.1 — Migration `0010_app_links.sql` (Size: S)
- ตาราง `app_links` ตาม `docs/backend.md` §2.1 ทุก CHECK (title 1–40 ตัวหลัง trim, url `https://` ไม่มีช่องว่าง ≤ 300 ตัว, icon_key 8 แบบ, color hex) + `user_id DEFAULT auth.uid()` + `UNIQUE (user_id, id)` + trigger `touch_updated_at` + trigger จำกัด 20 แถว (`app_private.raise_error('links_full')`)
- `REVOKE ALL` แล้ว GRANT SELECT/INSERT/DELETE และ UPDATE เฉพาะคอลัมน์ `title, url, icon_key, color, sort_order` ให้ `authenticated`; `ENABLE` + `FORCE ROW LEVEL SECURITY`; policy ของตัวเองทั้ง 4 operation
- Test `0010_app_links.test.sql`: url `http://…`, `javascript:alert(1)`, มีช่องว่าง, ยาว 301 ตัว → ถูกปฏิเสธ; `https://example.com/x` ผ่าน; icon/color นอกชุดถูกปฏิเสธ; แถวที่ 21 → `links_full`; user B อ่าน/แก้/ลบของ A ไม่ได้; `anon` ทำอะไรไม่ได้
- `npm run db:reset && npm run db:test` ผ่าน แล้ว `npm run db:types`

## Step 9.2 — ข้อมูลและไอคอน (Size: S)
- `src/features/apps/useAppLinks.ts`: `useQuery(['app-links'])` select `id, title, url, icon_key, color, sort_order` เรียง `sort_order, created_at`; mutation เพิ่ม/แก้/ลบ/สลับลำดับ invalidate `['app-links']`
  - เพิ่ม: `sort_order = max + 1`
  - เลื่อนขึ้น/ลง: สลับ `sort_order` ของสองแถว (สอง UPDATE ต่อกัน ถ้าแถวที่สองพลาดให้ refetch)
- `src/features/apps/url.ts` + vitest: `normalizeUrl(input)` → trim, ถ้าไม่มี scheme ให้เติม `https://`, ปฏิเสธ `http://` (ข้อความ "ใช้ได้เฉพาะลิงก์ https://"), ปฏิเสธที่ `new URL()` อ่านไม่ได้, ปฏิเสธ > 300 ตัว · `displayHost(url)` → hostname + path สั้น ๆ สำหรับแสดงผล
- `Icon.tsx`: เพิ่มไอคอนเส้น 24×24 stroke 1.9 ตามสไตล์เดิม: `globe`, `chart` (เส้นกราฟขึ้น), `card` (บัตร/ใบเสร็จ), `book`, `flask`, `code`, `star`, `heart`, และ `external` (ลูกศรออกมุมขวาบน)
- `errors.ts`: เพิ่ม `links_full: 'เพิ่มแอปได้สูงสุด 20 แอป ลบบางแอปก่อน'` (test เดิมที่ตรวจรหัสครบจะจับได้เอง)

## Step 9.3 — ส่วน "แอปของฉัน" ในหน้าตั้งค่า (Size: S)
แผง glass ใหม่ในหน้า `/settings` ต่อจากส่วน "หมวดหมู่" (`<section aria-labelledby>` + `<h2>` "แอปของฉัน"):
- คำอธิบายสั้น: "ลิงก์ไปเว็บแอปอื่นของคุณ จะแสดงใต้เมนูซ้ายและเปิดในแท็บใหม่"
- รายการ: ช่องไอคอน 40px (พื้นสีแอปโปร่ง `color + 22` ไอคอนสีแอป แบบเดียวกับไอคอนในหน้าเควส), ชื่อ, `displayHost` สีรอง, ปุ่ม `IconButton` เลื่อนขึ้น / เลื่อนลง (`aria-label` "เลื่อน {ชื่อ} ขึ้น"/"ลง", disabled ที่ขอบ), แก้ไข, ลบ (Dialog: "ลบลิงก์ {ชื่อ}? แอปนั้นไม่ได้ถูกลบ แค่เอาออกจากเมนู")
- ฟอร์มเพิ่ม/แก้ (ใช้ตัวเดียวกัน แก้ = เปิดใน Dialog): ชื่อ (≤ 40), ลิงก์ (placeholder `https://…github.io/…`, `inputMode="url"`), ไอคอน 8 แบบ (ปุ่มกลุ่ม `role="group"` `aria-pressed`), สี 12 สีจาก `CATEGORY_COLORS`, ตัวอย่างหน้าตาในเมนู, ปุ่ม "เพิ่มแอป" / "บันทึก"
- ตรวจด้วย `normalizeUrl` ก่อนส่ง; error DB 23514 → "ลิงก์หรือข้อมูลไม่ถูกต้อง", `links_full` → ข้อความจาก errors.ts
- ยังไม่มีแอป: ข้อความ "ยังไม่มีแอป เพิ่มแอปแรก เช่น พอร์ตหุ้น" — **ไม่ใส่ลิงก์ตัวอย่างให้เอง** (ผู้ใช้ใส่ลิงก์จริงเอง)

## Step 9.4 — รายการใต้เมนูซ้าย (Size: S)
ใน `AppShell.tsx` ใต้ `NAV_ITEMS`:
- แสดงเฉพาะเมื่อมีอย่างน้อย 1 แอป: เส้นคั่นบาง (`border-top` สี ink 10%) + หัวข้อเล็ก "แอปของฉัน" (14px, `--ink-soft`, ตัวพิมพ์ปกติ) + รายการ
- แต่ละแอป: `<a href={url} target="_blank" rel="noopener noreferrer">` สูง ≥ 44px (เล็กกว่าเมนูหลัก 52px), ไอคอนในช่องพื้นสีโปร่งของแอป, ชื่อ (ตัดด้วย ellipsis), ไอคอน `external` ขนาด 14 สีรองท้ายแถว และข้อความ sr-only " (เปิดในแท็บใหม่)"; ไม่มีสถานะ active
- จอแคบ (เมนูเป็นแถว wrap): แสดงเป็นชิปต่อจากเมนูหลักในแถวเดียวกันหลังเส้นคั่น `flex-basis` เท่ากับเมนูหลัก
- เมนูถูกพับ (`collapsed`) → ซ่อนไปด้วย ไม่ต้องมีที่อื่น
- query error/loading → ไม่แสดงส่วนนี้เลย (เมนูหลักต้องไม่กระพริบหรือเลื่อน)

## Definition of done
- `npm run build`, `npm run test`, `npm run db:test` ผ่าน
- ทดสอบมือ (เขียนผลในรายงาน): เพิ่ม "พอร์ตหุ้น" กับ "Subscription Tracker" ด้วยลิงก์จริง → โผล่ใต้เมนูทุกหน้าทันที; กดแล้วเปิดแท็บใหม่และ Quest Life ยังจับเวลาอยู่; พิมพ์ลิงก์ไม่มี `https://` → เติมให้; `http://` → แจ้งเตือน; เลื่อนลำดับแล้วเมนูเรียงตาม; เปิดอีกเครื่องเห็นรายการเดียวกัน; จอ 375px แสดงเป็นชิป; ใช้คีย์บอร์ดอย่างเดียวได้ครบ
- อัปเดต Progress ใน `docs/plan.md` · log 1 รายการใน Project Hub ตาม `CLAUDE.md` ข้อ 9 (เช่น "เพิ่มทางเชื่อมไปแอปอื่นใต้เมนู") · รายงานตาม `CLAUDE.md` ข้อ 8 · บอกผู้ใช้ให้ `npx supabase db push` (migration นี้เพิ่มตารางใหม่อย่างเดียว ไม่ต้องสำรองก่อน) แล้ว `git push` · หยุด
