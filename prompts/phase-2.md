# Phase 2 — เควส + บันทึก + จับเวลา (หัวใจของแอป)

อ่าน `CLAUDE.md` แล้วอ่าน `docs/backend.md` หัวข้อ 2.1 (quests, quest_logs, quest_completions, active_timers รวมย่อหน้า "schedule.kind แก้ไม่ได้" และ "Archive ตั้ง end_date"), 3, 4 ทั้งหมด, 5.2, 5.3, 5.6 (`get_today`), 6, 8, 10 (แถว 0003), 11 และดีไซน์ `docs/design/Main.dc.html` (เควสวันนี้, จับเวลา, ฉากหลัง), `docs/design/Quests.dc.html`
ทำ **Phase 2 เท่านั้น** แล้วหยุดรายงาน

## Step 2.1 — Migration `0003_quests.sql` (Size: L → ทำเป็น 2 commit)
**2.1a ตารางและกติกา**: `is_valid_schedule`, `is_due_on`, `quests` (CHECK `end_date >= start_date - 1`, trigger BEFORE UPDATE: ห้ามเปลี่ยน `schedule->>'kind'`, archive แล้วตั้ง `end_date` ตามกติกา e = วันนี้ถ้ามี log วันนี้ มิฉะนั้นเมื่อวาน), `quest_logs`, `quest_completions`, `active_timers` + RLS/GRANT ตาม §2.2 + index
**2.1b ฟังก์ชัน**: `app_private.recompute_completion` (§4.3 รวมข้อ 2 ที่ไม่ให้ completion ในวันที่ไม่ถึงรอบ และกรณี `refund_on_untick = false`), RPC (signature ล็อกตามนี้ — Postgres บังคับให้ argument ที่มี default อยู่ท้าย จึงวาง `p_request_id` ก่อน argument ที่มี default; supabase-js เรียกด้วยชื่อ ลำดับจึงไม่กระทบ client) `log_quest(p_quest_id uuid, p_value int, p_request_id uuid, p_log_date date default null, p_note text default null)`, `delete_quest_log(p_log_id uuid, p_request_id uuid)`, `start_timer(p_quest_id uuid, p_request_id uuid)`, `stop_timer(p_request_id uuid, p_confirm_long boolean default false, p_minutes_override int default null)`, `cancel_timer(p_request_id uuid)`, `get_today` v2 (เพิ่ม `timer`, `quests[]` พร้อม `progress`, `completed`, `goal_type`, `goal_value`, `coins`, `category {name,color}`, weekly `week_days_done/week_target`, และ `today_logs[]` ของแต่ละเควส `{id, value, source, created_at}`), `check_ledger` v2 (C1, C6, C9)
**Test** `0003_quests.test.sql`: ทุกข้อในแถว 0003 ของ §10 + ข้อ 2, 3 ของ §11 รวม: timer ในวันที่ไม่ถึงรอบ → มี log แต่ไม่มี completion; archive เควสที่ยังไม่ทำวันนี้ → `end_date` = เมื่อวาน และ `get_today` ไม่นับ

## Step 2.2 — หน้าเควส (Size: M)
ตาม `Quests.dc.html`:
- รายการเควส + ตัวกรอง (ทั้งหมด / ทุกวัน / เลือกวัน / ต่อสัปดาห์ / ปิดไว้), สวิตช์เปิด/ปิด (`active`), ปุ่ม "สร้างเควสใหม่"
- ฟอร์มด้านขวา: ชื่อ, หมวด, นับแบบ (ติ๊ก / นับครั้ง / จับเวลา) + เป้าต่อรอบ, ทำซ้ำ (ทุกวัน / เลือกวัน + ปุ่มวัน อา–ส / X ครั้งต่อสัปดาห์), Coins + ปุ่ม preset ง่าย/ปานกลาง/ยาก (ค่าจาก settings), ตัวอย่างการ์ด, ปุ่มบันทึก
- **ต่างจากดีไซน์ (ตาม backend)**: เมื่อแก้เควสที่มีอยู่แล้ว ปุ่ม "นับแบบ" และปุ่มชนิด "ทำซ้ำ" (ทุกวัน/เลือกวัน/ต่อสัปดาห์) เป็น disabled พร้อมข้อความ "เปลี่ยนไม่ได้หลังสร้างเควส ถ้าต้องการให้ลบแล้วสร้างใหม่" — แก้ได้เฉพาะชื่อ หมวด เป้า วันในสัปดาห์ จำนวนครั้ง และ Coins · ถ้าแก้เป้าหรือวัน แสดงคำเตือน "มีผลกับบันทึกครั้งต่อไปของรอบนี้"
- ปุ่ม "ลบเควส" = archive (Dialog: "ซ่อนเควสนี้? สถิติย้อนหลังยังอยู่")
- สร้าง/แก้ = INSERT/UPDATE ตรงตาม GRANT

## Step 2.3 — หน้าวันนี้: เควส + ฉากหลังตามความคืบหน้า (Size: M)
ตาม `Main.dc.html`:
- หัวหน้า: ประโยคสถานะ (ยังไม่เริ่มเควสวันนี้ / ฟ้าสว่างขึ้นทุกเควสที่ทำครบ / ครบทุกเควสวันนี้แล้ว ฟ้าสว่างเต็มที่), วันที่, แถบความคืบหน้า "เควสครบ X จาก N" (นับเฉพาะเควส daily/days; weekly แสดงในการ์ดแต่ไม่นับในแถบ)
- ฉากหลังท้องฟ้า + ดวงอาทิตย์ตาม p (`CLAUDE.md` ข้อ 5) และเก็บ p ล่าสุดไว้ให้หน้าอื่นใช้
- การ์ดเควส 3 แบบ: ติ๊ก (`log_quest` +1/−1), นับครั้ง (ปุ่ม − และ "+1 ข้อ"), จับเวลา (แถบ progress นาที, ปุ่ม "+15 นาที", ปุ่ม "จับเวลา"); weekly แสดง "สัปดาห์นี้ X/n วัน"
- ใต้แต่ละการ์ด: ปุ่มเล็ก "ดูบันทึกวันนี้" เปิดรายการ `today_logs` พร้อมปุ่มลบแต่ละรายการ (`delete_quest_log`; error `invalid_input` → "ลบรายการนี้ไม่ได้ ต้องลบรายการที่ตามมาก่อน") — **ไม่มีในดีไซน์ เพิ่มเพราะ backend ต้องมีทางแก้บันทึกผิด** ให้ดูกลมกลืนกับการ์ด
- ครบเป้า → `CoinFloat` + ตัวเลข Coins ขยาย

## Step 2.4 — จับเวลา (Size: M)
- แผงจับเวลา (คอลัมน์ขวาใน `Main.dc.html`): ชื่อเควส, เวลา mm:ss (หรือ h:mm:ss) คำนวณจาก `started_at` ชดเชยด้วย `server_now` ของ response, ปุ่มเริ่ม/หยุด/ยกเลิก
- **ระหว่างเดินไม่บันทึกอะไร** แถบ progress ของการ์ดแสดง `progress + นาทีที่เดินอยู่` แบบโปร่งกว่า (บอกว่ายังไม่บันทึก) แล้วบันทึกจริงตอนกดหยุด — ต่างจาก prototype ที่บวกทุกนาที
- เลือกเควสจับเวลาได้จากปุ่ม "จับเวลา" ในการ์ดเควสแบบนาที; มี timer เดินอยู่แล้ว → ปุ่มอื่นแสดง "กำลังจับเวลา: ชื่อเควส"
- `timer_already_running` → สลับไปแสดง timer ที่เดินอยู่ (อาจมาจากอีกเครื่อง)
- **Dialog ลืมหยุดจับเวลา (ไม่มีในดีไซน์ ออกแบบตามสไตล์ glass)** เมื่อได้ `timer_needs_confirm`: หัวข้อ "จับเวลาไว้นานกว่า 6 ชั่วโมง", ข้อความ "เริ่มตั้งแต่ {เวลา} รวม {ชม. นาที} ลืมกดหยุดหรือเปล่า", ตัวเลือก: "บันทึกทั้งหมด" (ซ่อนถ้าเกิน 1,440 นาที), "แก้เป็น [__] นาที" (ช่องตัวเลข 1–1440) , "ทิ้ง ไม่บันทึก" (`cancel_timer`) — ส่งใหม่ด้วย request_id ใหม่
- ข้ามเวลาเริ่มวันใหม่: บันทึกลงวันที่เริ่ม (backend จัดการ) UI แค่ refetch

## Definition of done
- `npm run build`, `npm run test`, `npm run db:test` ผ่าน · `check_ledger()` = 0
- ทดสอบมือ (เขียนผลในรายงาน): สร้างเควส 3 แบบ + แบบเลือกวัน + แบบต่อสัปดาห์ → หน้าวันนี้แสดงเฉพาะที่ถึงรอบ; จับเวลา 2 นาทีแล้ว reload ระหว่างเดิน → ยังเดินต่อ; ครบเป้าได้ Coins ครั้งเดียวแม้กดรัว; ลบบันทึกจนไม่ถึงเป้า → Coins คืน; แก้เควสเดิม → เปลี่ยนนับแบบ/ชนิดทำซ้ำไม่ได้
- อัปเดต Progress · รายงาน · บอกผู้ใช้: **สำรองข้อมูลแล้ว `npx supabase db push`** จากนั้น **ลองใช้จริง 2–3 วันก่อนสั่ง Phase 3** (checkpoint ในแผน) · หยุด
