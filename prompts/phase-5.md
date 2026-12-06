# Phase 5 — สถิติ

อ่าน `CLAUDE.md` แล้วอ่าน `docs/backend.md` หัวข้อ 4.3 (perfect day), 5.6 (`get_stats`), 10 (แถว 0006) และดีไซน์ `docs/design/Stats.dc.html`
ทำ **Phase 5 เท่านั้น** แล้วหยุดรายงาน

## Step 5.1 — Migration `0006_stats.sql` (Size: M)
- `get_stats(p_range text, p_at timestamptz default now()) returns jsonb` SECURITY INVOKER ตาม §5.6: `p_range` ∈ `last7` | `last30` | `year` (อื่น → `invalid_input`)
  - `buckets`: last7/last30 = รายวันถึงวันนี้, year = 12 เดือนของปีปฏิทินปัจจุบัน; แต่ละ bucket `{label, date_from, date_to, hours}`
  - `totals {hours, completions, coins_earned, perfect_days}` และ `prev_change_pct` (เทียบช่วงก่อนหน้าที่ยาวเท่ากัน; year เทียบช่วงเดียวกันของปีก่อน; null ถ้าช่วงก่อนเป็น 0)
  - `hours_by_category[] {name, color, hours}` (รวมหมวดที่ archive)
  - `heatmap[]` 140 วันล่าสุด `{date, level 0..4}` ตามเกณฑ์ §5.6
  - `top_quests[]` 5 อันดับ `{name, color, completions, hours, coins}`
  - "ชั่วโมง" นับเฉพาะเควสแบบนาที; perfect day ไม่นับ weekly
- Test `0006_stats.test.sql`: ทั้ง 3 ช่วง, `prev_change_pct`, heatmap ครบ 5 ระดับ, perfect day ไม่นับ weekly, hours นับเฉพาะ minutes, ข้อมูลผู้ใช้อื่นไม่ปน

## Step 5.2 — หน้าสถิติ (Size: M)
ตาม `Stats.dc.html` (กราฟทำด้วย CSS/SVG เอง ไม่ใช้ไลบรารี chart):
- หัว: "สถิติ" + ช่วงวันที่ + ปุ่มสลับ 7 วัน / 30 วัน / ปีนี้
- 4 ช่องตัวเลข: ชั่วโมงรวม (+ `prev_change_pct` เป็นข้อความ "+12% จากช่วงก่อน"), ทำสำเร็จ, Coins ที่ได้, วันที่ทำเควสครบ
- กราฟแท่งชั่วโมง: แท่งล่าสุดสีอำพัน ที่เหลือ `#52A8A0`, ชี้/โฟกัสแท่งแล้วแสดง "วันที่ X ชม." ด้านบน (ค่าเริ่มต้นแสดงค่าเฉลี่ย), 30 วันแสดง label ทุก 5 วัน, แต่ละแท่งเป็น `<button>` มี `aria-label`
- แยกตามหมวด: แถบแนวนอนสีหมวด + ชั่วโมง + %
- ความสม่ำเสมอ 20 สัปดาห์: grid 7 แถว × 20 คอลัมน์ (เรียงคอลัมน์ละสัปดาห์ เริ่มวันอาทิตย์) สี 5 ระดับตามดีไซน์ + legend "น้อย … มาก", ชี้ช่องแล้วแสดงวันที่และระดับ, คอนเทนเนอร์มี `role="img"` + `aria-label` สรุป
- ตาราง "เควสที่ทำมากที่สุด" (`<table>` + `<th scope="col">`)
- ช่วงที่ยังไม่มีข้อมูล: แสดงข้อความชวน "เริ่มทำเควสแล้วสถิติจะขึ้นที่นี่" แทนกราฟว่าง

## Definition of done
- build / test / db:test ผ่าน
- ทดสอบมือ: ตัวเลขชั่วโมงในหน้าสถิติตรงกับผลรวมนาทีที่เห็นในปฏิทินช่วงเดียวกัน
- อัปเดต Progress · รายงาน · บอกผู้ใช้ `db push` · หยุด
