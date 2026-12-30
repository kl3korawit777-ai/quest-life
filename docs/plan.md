# แผน: เว็บแอป Quest Life (ชื่อชั่วคราว) — ตาราง/งาน/เควส/To-do + ระบบแต้มแลกรางวัล + บันทึกชั่วโมงแบบเกม
สถานะ: **APPROVED 2026-12-06** — ดีไซน์และแบบหลังบ้านอนุมัติแล้ว, prompt ทุก phase อยู่ใน `prompts/` เริ่ม Phase 0 ได้

> รายละเอียดที่ใช้ลงมือจริง: **`docs/backend.md`** (schema/RPC — ชนะแผนนี้ถ้าขัดกัน), **`prompts/phase-N.md`** (ขอบเขตและ DoD ต่อ phase), **`CLAUDE.md`** (กติกากลาง) ส่วน Data model ในหัวข้อ 2 ของไฟล์นี้เป็นร่างแรก ใช้ `docs/backend.md` แทน
Ticket: — (ยังไม่มี tracker; แผนนี้คือ source of truth)

---

## 0. สรุปสิ่งที่จะสร้าง (หนึ่งย่อหน้า)
เว็บแอป (PWA ติดตั้งบนมือถือ/iPad/คอมได้) ที่รวม **To-do / งาน**, **เควส** (งานทำซ้ำ มีเป้า), **ปฏิทิน** และ **ระบบเกม**:
ทำงานหรือเควสสำเร็จได้ **Coins** ไว้แลก **รางวัลที่ตั้งเอง**
และ **บันทึกจำนวนครั้ง/ชั่วโมง** ที่ทำ (จับเวลาในแอปหรือกรอกเอง) ดูเป็นสถิติ/heatmap ได้
ทุกอย่าง (หมวด สี ไอคอน แต้ม รางวัล รอบการทำซ้ำ ธีม) ผู้ใช้ปรับเองได้

## 1. Glossary (นิยามคำที่ใช้ในแอป — ต้องตรงกันก่อนสร้าง)
| คำ | ความหมายในแอปนี้ |
| --- | --- |
| **งาน (Task / To-do)** | ทำครั้งเดียว ติ๊กแล้วจบ มี/ไม่มีวันครบกำหนดก็ได้ ให้ Coins ตอนติ๊ก |
| **เควส (Quest)** | งานที่ **ทำซ้ำตามรอบ** (ทุกวัน / บางวันในสัปดาห์ / X ครั้งต่อสัปดาห์) และมี **เป้า** 1 ใน 3 แบบ: ✔ ติ๊ก, 🔢 จำนวนครั้ง, ⏱ นาที/ชั่วโมง |
| **บันทึก (Log)** | ทุกครั้งที่ทำเควส = 1 แถว (จำนวน หรือ นาที, แหล่งที่มา: timer/กรอกเอง) → ใช้คิดสถิติ |
| **Coins (แต้ม)** | สกุลเงินในแอป ใช้แลกรางวัล — **ใช้แล้วลด** |
| **รางวัล (Reward)** | ผู้ใช้ตั้งเอง (ชื่อ ไอคอน ราคา Coins, แลกซ้ำได้/ครั้งเดียว) แลกแล้วเก็บประวัติ |

## 2. สถาปัตยกรรม (ล็อกแล้ว — Q1: Supabase + login)
- **Frontend:** Vite + React + TypeScript + Tailwind, HashRouter (GitHub Pages ไม่รองรับ SPA path routing), PWA manifest + service worker
- **Backend/Data:** Supabase (Auth + Postgres + Row Level Security ตาม `user_id`) → sync ทุกอุปกรณ์
- **Deploy:** GitHub Pages ผ่าน GitHub Actions
- **หลักการสำคัญของระบบแต้ม:** ยอด Coins **ไม่เก็บเป็นตัวเลขเดียวที่แก้ทับ** แต่เก็บเป็น **สมุดบัญชี (ledger) แบบเพิ่มอย่างเดียว** แล้วรวมยอด → ติ๊กผิดแล้วยกเลิก = เพิ่มรายการติดลบ, ยอดไม่มีวันเพี้ยน, ตรวจย้อนหลังได้
- **ตรรกะเกมเป็น pure functions** ใน `src/lib/game/` (คิดแต้ม, "เควสนี้ต้องทำวันนี้ไหม", สรุปชั่วโมง/ครั้ง) → เขียน unit test ได้ ไม่ผูกกับ UI/DB

### Data model (ร่าง)
| ตาราง | คอลัมน์หลัก |
| --- | --- |
| `profiles` | user_id, display_name, settings (jsonb: ธีม, สีหลัก, ภาษา, preset ความยาก) |
| `categories` | id, user_id, name, color, icon, sort_order, archived |
| `tasks` | id, user_id, title, notes, category_id, due_date, due_time, difficulty, coins, completed_at, archived |
| `quests` | id, user_id, title, category_id, goal_type (`check`/`count`/`minutes`), goal_value, schedule (jsonb: daily / weekdays[] / times_per_week), coins, bonus_rule (jsonb, nullable), start_date, end_date, active |
| `quest_logs` | id, user_id, quest_id, log_date, value, source (`timer`/`manual`), started_at, ended_at, note |
| `active_timers` | user_id, quest_id, started_at (1 แถวต่อผู้ใช้ → reload/สลับเครื่องแล้ว timer ยังเดินต่อ) |
| `quest_completions` | id, user_id, quest_id, period_key (เช่น `2026-12-06` หรือ `2026-W49`) — **UNIQUE(quest_id, period_key)** กันได้แต้มซ้ำ |
| `rewards` | id, user_id, title, icon, cost, repeatable, stock, active |
| `ledger` | id, user_id, coins_delta, reason (`task`/`quest`/`reward`/`adjust`/`bonus`), ref_id, created_at |

## 3. Phases (เรียงเสี่ยงสุดก่อน, ทุก phase เป็น vertical slice ใช้งานได้จริงบนเว็บที่ deploy แล้ว)

### Phase 0: โครง + Login + Deploy (พิสูจน์ส่วนที่เสี่ยงที่สุดก่อน)
Verified when: เปิดเว็บบน GitHub Pages จากมือถือและคอม → login ได้ → เห็นหน้า Home ว่าง, ติดตั้งเป็นแอป (Add to Home Screen) ได้
Files to touch: `package.json`, `vite.config.ts`, `src/*`, `.github/workflows/deploy.yml`, `supabase/migrations/0001_foundation.sql`, `supabase/tests/0001_foundation.test.sql`, `docs/SETUP.md`
#### Step 0.1: Scaffold + deploy หน้าเปล่า (Size: S)
- Acceptance: build ผ่าน; deploy ขึ้น GitHub Pages อัตโนมัติเมื่อ push main
- Verification: `npm run build` + เปิด URL จริง
- Test seams: — (smoke)
- Blocked by: none
#### Step 0.2: Supabase Auth + RLS baseline (Size: M)
- Acceptance: login/logout ได้บน URL จริง (redirect ถูกต้องกับ HashRouter); ตาราง `profiles` มี RLS — ผู้ใช้เห็นเฉพาะของตัวเอง
- Verification: `npm run build`; ทดสอบ 2 บัญชีว่ามองไม่เห็นข้อมูลกัน
- Test seams: RLS policy (ทดสอบผ่าน SQL editor ด้วย 2 user)
- Blocked by: 0.1
#### Step 0.3: AppShell + UI kit + หน้า Login + เส้นทาง 8 หน้า (Size: M) — แทน prototype เดิม เพราะดีไซน์ทุกหน้าอนุมัติบนแคนวาสแล้ว (ดู `prompts/phase-0.md`)
- Acceptance: mockup หน้า Today + การ์ดเควส + แถบ Coins สไตล์ "โมเดิร์นสะอาด + กลิ่นเกม" (Q3); คุณอนุมัติ
- Verification: คุณดูแล้วตอบ "ผ่าน"
- Blocked by: none (ทำคู่กับ 0.1 ได้)

### Phase 1: งาน (To-do) + หมวดหมู่ + Ledger แต้ม — slice แรกของระบบเกม
Verified when: สร้างงาน → ติ๊ก → Coins ขึ้นทันที → ยกเลิกติ๊ก → แต้มกลับเท่าเดิม; รีเฟรช/เปิดอีกเครื่องยอดตรงกัน
Files to touch: `supabase/migrations/0002_tasks_ledger.sql`, `src/lib/game/points.ts`, `src/features/tasks/*`, `src/features/categories/*`, `src/components/HudBar.tsx`
#### Step 1.1: หมวดหมู่ (CRUD, สี, ไอคอน, เรียงลำดับ) (Size: S) — Blocked by: 0.2
#### Step 1.2: งาน CRUD + วันครบกำหนด + ความยาก (Easy/Normal/Hard → แต้มเริ่มต้น แก้เองได้) (Size: M) — Blocked by: 1.1
#### Step 1.3: Ledger + ยอด Coins บนแถบ HUD + undo (Size: M) — Blocked by: 1.2
- Test seams: unit test `points.ts` (`npm run test`)

### Phase 2: เควส + บันทึก + Timer (หัวใจของแอป)
Verified when: สร้างเควส 3 แบบ (ติ๊ก / นับครั้ง / นาที) → หน้า Today แสดงเฉพาะเควสที่ถึงรอบ → จับเวลา 1 นาทีแล้ว reload หน้า timer ยังเดิน → ครบเป้าได้แต้ม **ครั้งเดียวต่อรอบ**
Files to touch: `supabase/migrations/0003_quests.sql`, `supabase/tests/quests.test.sql`, `src/features/quests/*`, `src/features/timer/*`, `src/routes/Today.tsx`
#### Step 2.1: เควส CRUD + รอบการทำซ้ำ + `isDueOn(date)` (Size: M) — Blocked by: 1.3
- Test seams: pgTAP ทดสอบ `is_due_on` และ `period_key` ใน SQL (daily / weekdays / X ครั้งต่อสัปดาห์, ข้ามเดือน/ปี, ตี 4) — ตามแบบหลังบ้าน ฝั่ง TS ไม่มี `schedule.ts`
#### Step 2.2: บันทึกแบบกรอกเอง + ครบเป้า → ledger (กันซ้ำด้วย UNIQUE period_key) (Size: M) — Blocked by: 2.1
#### Step 2.3: Timer (start/pause/stop, เก็บสถานะใน DB) → สร้าง log อัตโนมัติ (Size: M) — Blocked by: 2.2

**Checkpoint หลัง Phase 2:** ให้คุณลองใช้จริง 2–3 วันก่อนไปต่อ

### Phase 3: ร้านแลกรางวัล
Verified when: สร้างรางวัล → แลก → Coins ลด → Coins ไม่พอแลกไม่ได้ → มีประวัติการแลก
Files: `supabase/migrations/0004_rewards.sql` (+ ฟังก์ชัน `redeem_reward` ใน Postgres ให้ตรวจยอด+หักแต้มใน transaction เดียว), `src/features/rewards/*`
#### Step 3.1: รางวัล CRUD (ครั้งเดียว/แลกซ้ำได้/จำนวนจำกัด) (Size: S) — Blocked by: 1.3
#### Step 3.2: แลกรางวัล (atomic) + ประวัติ (Size: M) — Blocked by: 3.1

### Phase 4: ปฏิทิน
Verified when: มุมมองเดือน/สัปดาห์/วัน แสดงงานที่ครบกำหนด + เควสที่ถึงรอบ + สิ่งที่ทำไปแล้ว; กดวันไหนก็ดู/เพิ่มงานวันนั้นได้
Files: `src/features/calendar/*`
#### Step 4.1: Month view + จุดสีตามหมวด (Size: M) — Blocked by: 2.2
#### Step 4.2: Week/Day view + เพิ่มงานจากวันที่เลือก (Size: M) — Blocked by: 4.1

### Phase 5: สถิติแบบเกม
Verified when: เห็นชั่วโมงรวม/จำนวนครั้งต่อเควส-หมวด (วัน/สัปดาห์/เดือน), heatmap แบบ GitHub, กราฟ, Coins ที่ได้/ใช้ต่อช่วงเวลา; ตัวเลขตรงกับ log จริง
Files: `src/features/stats/*`, `src/lib/game/stats.ts`
#### Step 5.1: สรุปชั่วโมง/ครั้ง + กราฟ (Size: M) — Blocked by: 2.3
#### Step 5.2: Heatmap + สรุป Coins ได้/ใช้ (Size: M) — Blocked by: 5.1

### Phase 6: Settings + ปรับแต่ง + สำรองข้อมูล + ขัดเกลา
Verified when: เปลี่ยนธีม/สีหลัก/preset แต้ม/เวลาเริ่มวันใหม่ แล้วมีผลทั้งแอป; แอนิเมชันได้แต้ม/แลกรางวัลทำงาน
#### Step 6.1: หน้า Settings (ธีม light/dark + สีหลัก, preset ความยาก, ภาษา) (Size: M) — Blocked by: 1.3
#### ~~Step 6.2: Export/Import JSON~~ — ตัดออก (ผู้ใช้เลือกไม่ต้องมีระบบสำรองข้อมูล 6 ธ.ค. 2569)
#### Step 6.3: แอนิเมชันแบบเกม (ได้ Coins, ครบเป้าเควส, แลกรางวัล) (Size: S) — Blocked by: 2.2

### Phase 7: กระดานให้กำลังใจ (ฟีเจอร์ "กระดาน" — แยกเป็นกระดานส่วนตัว ไม่เชื่อมกับ Coins/เควส)
ที่มา: ระบบจากไฟล์ "🌷 กระดานให้กำลังใจ" ของคุณ (โน้ตกระดาษพาสเทลติดเทปวาชิ มุมกระดาษม้วน เอียงสุ่ม, ลากย้ายได้, เปลี่ยนสีรายแผ่น, ลบแบบหมุนหาย, ถาดสติกเกอร์ลากมาวาง, แผงเขียนโน้ตแบบกระจกซ่อนได้) ปรับให้เข้ากับดีไซน์ Tide glass — ดีไซน์อยู่ที่ artboard `Board.dc.html`
ทำก่อน phase อื่นได้ เพราะต้องการแค่ login (Blocked by: 0.2)
Verified when: เพิ่มโน้ต → ลากย้าย → รีเฟรช/เปิดอีกเครื่อง ตำแหน่ง สี และสติกเกอร์อยู่ที่เดิม; บนมือถือเห็นเป็นรายการ 2 คอลัมน์
Files to touch: `supabase/migrations/0005_board.sql`, `src/features/board/*`, `src/lib/board/layout.ts`
#### Step 7.1: ตาราง `board_items` + RLS (Size: S) — Blocked by: 0.2
- คอลัมน์: id, user_id, kind (`note`/`sticker`), text (≤160 ตัวอักษร, note เท่านั้น), color (`mint`/`butter`/`blush`/`lilac`/`peach`/`sky`), sticker_key, x_pct, y_pct (0–100 = มุมซ้ายบนเทียบกับขนาดกระดาน), rotation, z, created_at, updated_at
#### Step 7.2: กระดานบนจอกว้าง ≥768px — โน้ต + ลากย้าย + เปลี่ยนสี + ลบ (Size: M) — Blocked by: 7.1
- บันทึกตำแหน่งตอนปล่อยเมาส์/นิ้ว (ไม่บันทึกทุกครั้งที่ขยับ); ลากแล้วยกขึ้นบนสุด (z); มีปุ่มย้ายด้วยลูกศรสำหรับคีย์บอร์ด
- Test seams: unit test `layout.ts` (แปลง px ↔ %, clamp ไม่ให้หลุดขอบ)
#### Step 7.3: ถาดสติกเกอร์ 8 แบบ (SVG ในตัว ไม่ใช้ emoji) — ลากมาวาง หรือกดเพื่อวางกลางกระดาน (Size: M) — Blocked by: 7.2
#### Step 7.4: มุมมองมือถือ <768px = รายการการ์ด 2 คอลัมน์ ลากไม่ได้ แต่เพิ่ม/แก้สี/ลบได้ (Size: S) — Blocked by: 7.2

### Phase 8: เป้าหมาย (รายการเป้าระยะสั้น กลาง ยาว)
ดีไซน์อยู่ที่ artboard `Goals.dc.html`
Verified when: เพิ่มเป้าแต่ละระยะได้ → นับถอยหลังถูกต้อง (อีก N วัน / ครบกำหนดวันนี้ / เลยกำหนด N วัน / ไม่กำหนดวัน) → ติ๊กสำเร็จได้โบนัส Coins ครั้งเดียว → ยกเลิกติ๊กแล้ว Coins คืน
Files to touch: `supabase/migrations/0006_goals.sql`, `src/features/goals/*`, `src/lib/game/countdown.ts`
#### Step 8.1: ตาราง `goals` + RLS (Size: S) — Blocked by: 1.3
- คอลัมน์: id, user_id, title, horizon (`short`/`mid`/`long`), due_date (nullable), bonus_coins, done_at (nullable), created_at
- ledger เพิ่ม reason `goal`; ติ๊ก = +bonus, ยกเลิกติ๊ก = −bonus (กันซ้ำด้วยการเช็ก done_at ใน Postgres function เดียวกับการเขียน ledger)
#### Step 8.2: หน้าเป้าหมาย — ฟอร์มเพิ่ม, 3 คอลัมน์เรียงตามวันกำหนดใกล้สุด, ส่วน "สำเร็จแล้ว" พับได้, ลบเป้า (Size: M) — Blocked by: 8.1
- ระยะเลือกเองตอนสร้าง (ไม่คำนวณจากวันที่); โบนัสเริ่มต้น สั้น 30 / กลาง 100 / ยาว 300 แก้ได้
- Test seams: unit test `countdown.ts` (ข้ามเดือน/ปี, วันนี้, เลยกำหนด, ไม่มีวัน)

### Phase 9: แอปของฉัน (ทางเชื่อมไปเว็บแอปอื่น) — เพิ่ม 17 ธ.ค. 2569
ที่มา: ผู้ใช้อยากกดไปเว็บแอปอื่นของตัวเองได้จาก Quest Life เริ่มด้วย **พอร์ตหุ้น** และ **Subscription Tracker**
Verified when: เพิ่มแอปในหน้าตั้งค่า → โผล่ใต้เมนูซ้ายทุกหน้าทันที → กดแล้วเปิดแท็บใหม่ → เปิดอีกเครื่องเห็นรายการเดียวกัน; ลิงก์ที่ไม่ใช่ `https://` บันทึกไม่ได้
Files to touch: `supabase/migrations/0010_app_links.sql`, `supabase/tests/0010_app_links.test.sql`, `src/features/apps/*`, `src/components/layout/AppShell.tsx`, `src/components/ui/Icon.tsx`, `src/features/settings/SettingsPage.tsx`, `src/lib/api/errors.ts`
#### Step 9.1: ตาราง `app_links` + RLS (Size: S) — Blocked by: 0.2
- ตามแบบใน `docs/backend.md` §2.1 (app_links) — CRUD ตรง ไม่เกี่ยวกับ Coins, จำกัด 20 แอป, ลิงก์ต้องเป็น `https://`
#### Step 9.2: ส่วน "แอปของฉัน" ในหน้าตั้งค่า (Size: S) — Blocked by: 9.1
- เพิ่ม/แก้/ลบ/เลื่อนลำดับ, เลือกไอคอน 8 แบบและสี 12 สีของหมวด
#### Step 9.3: รายการ "แอปของฉัน" ใต้เมนูซ้าย (Size: S) — Blocked by: 9.1
- เปิดแท็บใหม่ (`target="_blank" rel="noopener noreferrer"`), ซ่อนทั้งส่วนเมื่อยังไม่มีแอป, ซ่อนไปพร้อมเมนูเมื่อพับเมนู

### Phase 10: CV บันทึกรายสัปดาห์ — เพิ่ม 19 ธ.ค. 2569
ที่มา: ผู้ใช้มีไฟล์ `cv-timeline.html` (เก็บใน localStorage) อยากให้เป็นฟีเจอร์ในแอปและเก็บใน Supabase ซิงก์ทุกเครื่อง; ขอบเขตครบเหมือนไฟล์เดิม (ยกเว้นชื่อ/คำโปรยโปรไฟล์)
Verified when: เพิ่มด้านและบันทึกรายสัปดาห์ → เห็นในไทม์ไลน์/แดชบอร์ด → เปิดอีกเครื่องเห็นเหมือนกัน; นำเข้าไฟล์ JSON ที่ส่งออกจากไฟล์เดิมได้
Files to touch: `supabase/migrations/0012_cv.sql`, `supabase/tests/0012_cv.test.sql`, `src/features/cv/*`, `src/router.tsx`, `src/components/layout/AppShell.tsx`, `src/components/ui/Icon.tsx`, `src/lib/api/errors.ts`
#### Step 10.1: ตาราง `cv_areas`, `cv_entries` + RLS (Size: M) — Blocked by: 0.2
- ตามแบบใน `docs/backend.md` §2.1 — CRUD ตรง ไม่เกี่ยวกับ Coins; สัปดาห์เริ่มวันจันทร์; ลบด้านแล้วบันทึกหายตาม (UI ให้เลือกย้ายก่อน)
#### Step 10.2: หน้า CV — ไทม์ไลน์, แดชบอร์ด, ด้าน/สำรองข้อมูล (Size: L) — Blocked by: 10.1
- "สัปดาห์ปัจจุบัน" ใช้ `get_today().day` แล้วหาวันจันทร์ฝั่งเว็บ (ไม่ใช่ logic ของเควส/period)
- Test seams: unit test `weeks.ts`, `stats.ts`, `importExport.ts`

### Phase 11: ผู้ช่วย AI — เพิ่ม 30 ธ.ค. 2569
- โมเดล `claude-haiku-5-5` ผ่าน Supabase Edge Function; สรุป 12.00 น. + chat; เสนอลำดับ/ปรับเควส (ผู้ใช้กดยืนยันเอง)
- 11.1 แกน AI + จัดเควส · 11.2 หน้าสุขภาพ · 11.3 กล่องจดหมายหน้าแรก (Gmail Apps Script) · 11.4 รับสรุปจากพอร์ตหุ้น + Subscription Tracker
- 11.2 เพิ่มการอัปโหลดภาพหน้าจอรายงานสุขภาพให้ AI อ่านตัวเลข (ผู้ใช้ขอ 30 ธ.ค. 2569); คะแนนคำนวณด้วยสูตรในแอป; เป้าคงที่ 10,000 ก้าว / 300 กิโลแคลอรี / 30 นาที
- ผู้ช่วยชื่อ Stella ปุ่มลอยมุมขวาล่างทุกหน้า (ผู้ใช้อนุมัติแบบ 30 ธ.ค. 2569)

## 4. Decision log
| Decision | Chosen option | Why |
| --- | --- | --- |
| เก็บแต้มอย่างไร | Ledger เพิ่มอย่างเดียว + รวมยอด | ยอดไม่เพี้ยน, undo ง่าย, ดูย้อนหลังได้ |
| กันได้แต้มเควสซ้ำ | UNIQUE(quest_id, period_key) ใน DB | กันได้แม้กดรัว/2 เครื่องพร้อมกัน |
| แลกรางวัล | Postgres function ใน transaction เดียว | กัน Coins ติดลบตอนกดพร้อมกัน |
| Timer | เก็บ `started_at` ใน DB ไม่ใช่นับใน browser | reload/ปิดจอ/สลับเครื่องแล้วไม่หาย |
| Auth | Email + password, ปิด "Confirm email" ใน Supabase | ไม่มี redirect ลิงก์อีเมล → ไม่ชนกับ HashRouter บน GitHub Pages |
| Repo/base path | `quest-life` → Vite `base: '/quest-life/'` | ค่าเริ่มต้น เปลี่ยนได้ถ้าคุณตั้งชื่อ repo อื่น |
| Routing | HashRouter | GitHub Pages ไม่รองรับ path routing ของ SPA |
| Q1 เก็บข้อมูล | Supabase + login, GitHub Pages | sync ทุกเครื่อง, stack เดียวกับ Project Hub |
| Q2 ระบบเกม | **Coins อย่างเดียว** (ไม่มี XP/Level/Streak/Achievements) | ผู้ใช้เลือก — ความ "เหมือนเกม" มาจากสถิติชั่วโมง/ครั้ง + แอนิเมชัน |
| Q3 สไตล์ | โมเดิร์นสะอาด + กลิ่นเกม | ใช้ทุกวันได้ไม่ล้าตา |
| Q4 วิธีส่งงาน | Prompt Claude Code ทีละ phase | คุณรันเองบนเครื่อง ทุก prompt ต้องตัดสินใจครบในตัว |
| กระดาน: เชื่อมกับเกม | ไม่เชื่อม เป็นกระดานส่วนตัว | ผู้ใช้เลือก |
| กระดาน: บนมือถือ | เรียงเป็นรายการ 2 คอลัมน์ ลากไม่ได้ | ผู้ใช้เลือก — จอเล็กวางโน้ตอิสระแล้วทับกัน |
| กระดาน: จำนวน | กระดานเดียว | ผู้ใช้เลือก — เพิ่มหลายกระดานทีหลังได้ด้วยคอลัมน์ board_id |
| กระดาน: เก็บตำแหน่ง | % ของขนาดกระดาน ไม่ใช่ px | iPad กับคอมจอไม่เท่ากัน โน้ตยังอยู่ตำแหน่งเดิมเมื่อเทียบสัดส่วน |
| ยอด Coins ติดลบได้ไหม | ได้ (เช่น ยกเลิกติ๊กหลังใช้ Coins ไปแล้ว) แต่แลกรางวัลได้เฉพาะตอนยอด ≥ ราคา | ผู้ใช้เลือก — แก้ติ๊กผิดได้เสมอ ยอดสะท้อนความจริง |
| สำรองข้อมูล | ไม่มี export/import ในแอป แต่ทำ `supabase db dump` ด้วยมือหลัง Phase 1 และก่อน migration ที่เปลี่ยนข้อมูลทุกครั้ง (เก็บนอก repo สาธารณะ) | ผู้ใช้แก้แบบหลังบ้าน 6 ธ.ค. 2569 — free tier ไม่มี backup อัตโนมัติ |
| Signup สาธารณะ | ปิดหลังสร้างบัญชีตัวเอง **ก่อนเริ่ม Phase 0** | ผู้ใช้แก้แบบหลังบ้าน — ตารางส่วนใหญ่ไม่มีเพดานแถว |
| สภาพแวดล้อมพัฒนา | Docker Desktop + Supabase local, Supabase project ใหม่, โค้ดอยู่ที่ `Downloads\PROJECT612` | ผู้ใช้เลือก — ทดสอบได้โดยไม่แตะข้อมูลจริง (ledger ลบไม่ได้) |
| ผู้ลงมือ | Claude Code บนเครื่องผู้ใช้ ตาม `prompts/phase-N.md` + `CLAUDE.md`; ผู้ใช้ `git push` และ `supabase db push` เอง | ผู้ใช้เลือก (Q4) |
| เควส: แก้หลังสร้าง | `goal_type` และ `schedule.kind` ล็อก (แก้ได้แค่ weekdays / n / เป้า / Coins); archive = ตั้ง `end_date` อัตโนมัติ | ผู้ใช้แก้แบบหลังบ้าน — period_key คนละรูปแบบ เปลี่ยนกลางทางแล้ว Coins ซ้ำ |
| ไม่มีเซิร์ฟเวอร์ของตัวเอง | Postgres + RLS + RPC บน Supabase, ไม่มี cron, ไม่มี realtime | ผู้ใช้คนเดียว โหลดต่ำ — โหลดใหม่เมื่อกลับมาที่แท็บพอ |
| แอปของฉัน: ที่มาของรายการ | เก็บใน Quest Life (ตาราง `app_links`) แก้ได้ในหน้าตั้งค่า ไม่ดึงจาก Project Hub | ผู้ใช้เลือก 17 ธ.ค. — ดึงจาก Hub ต้องเปิดทางอ่านสาธารณะใน Hub และห้ามใส่ token ของ Hub ในเว็บ |
| แอปของฉัน: ตำแหน่ง/การเปิด | ใต้เมนูซ้ายเท่านั้น (ไม่มีหน้าแยก ไม่มีแผงในหน้าวันนี้), เปิดแท็บใหม่ | ผู้ใช้เลือก — timer ที่เดินอยู่ไม่หายจากจอ |
| แอปของฉัน: ไอคอน | เลือกจาก 8 ไอคอนเส้นในตัว + สีจาก 12 สีของหมวด ไม่ดึง favicon จากเว็บอื่น | ไม่ส่งคำขอไปบริการภายนอก ดูกลมกลืนกับเมนู |
| เป้าหมาย: รูปแบบ | รายการเป้าแบ่งระยะสั้น/กลาง/ยาว ไม่มีหลักไมล์ ไม่ผูกเควส | ผู้ใช้เลือก |
| เป้าหมาย: นับผล | ติ๊กเองอย่างเดียว | ผู้ใช้เลือก |
| เป้าหมาย: Coins | โบนัสตอนติ๊กสำเร็จ ตั้งเองได้ต่อเป้า | ผู้ใช้เลือก |
| เป้าหมาย: วันกำหนด | มี พร้อมนับถอยหลัง (ไม่ใส่วันได้ สำหรับเป้าระยะยาว) | ผู้ใช้เลือก |
| กระดาน: ฟอนต์โน้ต | Mali (ลายมือ) เฉพาะข้อความบนโน้ต | ให้โน้ตรู้สึกเป็นของเขียนเอง ส่วน UI ยังเป็น Anuphan |
| AI ช่วยวางแผน | ย้ายจาก Never (v1) มาเป็น Phase 11 | ผู้ใช้ขอ 30 ธ.ค. 2569 |
| AI: แก้ข้อมูลเอง | ไม่ได้ เสนอเท่านั้น | กันข้อความจากภายนอกสั่งให้ AI แก้ข้อมูล |
| มี cron | ใช้ pg_cron เฉพาะสรุป AI รายวัน (แทนข้อ "ไม่มี cron") | ต้องสรุปแม้ไม่ได้เปิดแอป |

## 5. Not yet specified
- Phase 0: ชื่อ repo / โฟลเดอร์บนเครื่อง — ถามพร้อมส่ง prompt Phase 0
- Phase 6: เสียงประกอบ (มี/ไม่มี) — ตัดสินตอน Phase 6
- หลังบ้าน: แบบละเอียดใน `plans/pending/quest-life-backend.md` — **รอผู้ใช้ตรวจ** ทุก phase ให้ทำตาม migration และ RPC ในไฟล์นั้น
- ชื่อแอปจริง + โลโก้ — ใช้ "Quest Life" ชั่วคราว

## 6. Always / Never
- **Always:** ข้อมูลแยกตามผู้ใช้ด้วย RLS; ทุกค่าที่เป็น "กติกาเกม" (แต้ม, สี, หมวด, รอบ, ราคารางวัล) ผู้ใช้แก้ได้; ใช้ได้ทั้งมือถือ/iPad/คอม; UI ภาษาไทย
- **Never (v1):** แจ้งเตือน push, sync กับ Google Calendar, โหมดหลายคน/เพื่อน/leaderboard, XP/Level/Streak/Achievements (เพิ่มทีหลังได้เพราะ ledger รองรับ), ระบบหักแต้มเมื่อพลาดเควส (มีเป็นตัวเลือกปิดไว้ได้ภายหลัง), จ่ายเงินจริง, AI ที่แก้ข้อมูลเอง, export/import ข้อมูล, กระดานผูกกับ Coins/เควส, หลายกระดาน, หลักไมล์ย่อยในเป้าหมาย, เป้าหมายนับผลอัตโนมัติจากเควส, ดึงรายการแอปจาก Project Hub, ดึง favicon จากเว็บภายนอก

## 7. Progress
| Phase | Status |
| --- | --- |
| ดีไซน์ทุกหน้า (แคนวาส Design) | ✅ 9 หน้า รวมกระดานและเป้าหมาย |
| แบบหลังบ้าน | ✅ อนุมัติ 6 ธ.ค. 2569 (`docs/backend.md`) |
| prompt ทุก phase + CLAUDE.md | ✅ อยู่ใน `prompts/` |
| 0 โครง + Login + Deploy | ✅ ใช้ได้จริง (ผู้ใช้ยืนยัน 8 ธ.ค. 2569) |
| 1 งาน + Ledger | ✅ ใช้ได้จริง (ผู้ใช้ยืนยัน 8 ธ.ค. 2569) |
| 2 เควส + Log + Timer | ✅ ใช้ได้จริง (ผู้ใช้ยืนยัน 8 ธ.ค. 2569) |
| 3 ร้านรางวัล | ✅ ใช้ได้จริง (ผู้ใช้ยืนยัน 8 ธ.ค. 2569) |
| 4 ปฏิทิน | ✅ ใช้ได้จริง (ผู้ใช้ยืนยัน 8 ธ.ค. 2569) |
| 5 สถิติ | ✅ ใช้ได้จริง (ผู้ใช้ยืนยัน 8 ธ.ค. 2569) |
| 6 ตั้งค่า + ธีม + ขัดเกลา | ✅ ใช้ได้จริง (ผู้ใช้ยืนยัน 8 ธ.ค. 2569) |
| 7 กระดานให้กำลังใจ | ✅ ใช้ได้จริง (ผู้ใช้ยืนยัน 8 ธ.ค. 2569) |
| 8 เป้าหมาย | ✅ ใช้ได้จริง (ผู้ใช้ยืนยัน 8 ธ.ค. 2569) |
| 9 แอปของฉัน | ✅ ใช้ได้จริง (ผู้ใช้ยืนยัน 17 ธ.ค. 2569); migration `0010_app_links` อยู่บน production แล้ว; **ยังไม่ได้รัน `db:test`** ของ 0010 (เครื่องไม่มี WSL จึงรัน Docker ไม่ได้) |
| 10 CV บันทึกรายสัปดาห์ | 🔧 push และรัน migration `0012_cv` บน production แล้ว; รอผู้ใช้ยืนยันว่าใช้ได้; **ยังไม่ได้รัน `db:test`** (ไม่มี Docker) |
| 11.1 ผู้ช่วย AI: แกน + จัดเควส | 🔧 push, migration `0013_ai`, ฟังก์ชัน `ai` ขึ้น production แล้ว; รอ API key และผู้ใช้ทดสอบ; **ยังไม่ได้รัน `db:test`** |
| 11.2 หน้าสุขภาพ + อ่านภาพ | 🔧 ขึ้น production แล้ว; รอผู้ใช้ทดสอบ; **ยังไม่ได้รัน `db:test`** |
| 11.3 กล่องจดหมาย + Stella ลอยมุมจอ | 🔧 โค้ดเสร็จ; ผู้ใช้ต้องติดตั้ง Apps Script เอง (`docs/gmail-apps-script.md`); **ยังไม่ได้รัน `db:test`** |
