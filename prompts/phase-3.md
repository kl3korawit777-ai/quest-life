# Phase 3 — ร้านรางวัล + ประวัติ Coins

อ่าน `CLAUDE.md` แล้วอ่าน `docs/backend.md` หัวข้อ 2.1 (rewards, redemptions), 2.2, 3 (I12, I13), 5.4 (รวม `get_coin_history`), 5.6 (`get_today` ส่วน `nearest_reward`, `check_ledger` C7), 6, 8, 10 (แถว 0004), 11 ข้อ 4 และดีไซน์ `docs/design/Rewards.dc.html`, `docs/design/Main.dc.html` (แผง "รางวัลที่ใกล้แลกได้")
ทำ **Phase 3 เท่านั้น** แล้วหยุดรายงาน

## Step 3.1 — Migration `0004_rewards.sql` (Size: M)
- ตาราง `rewards` (type repeat/once/stock, `stock_remaining` ตาม CHECK; `once` เริ่ม stock 1), `redemptions` (snapshot title/cost, `ledger_id` UNIQUE) + RLS/GRANT ตาม §2.2
- RPC `redeem_reward(p_reward_id uuid, p_request_id uuid)` ตาม §5.4 ทีละขั้น (lock user + `FOR UPDATE` reward, ตรวจ archived → sold out → balance แล้วจึงหัก)
- `get_coin_history(p_limit int default 30, p_before timestamptz default null)` ตาม §5.4
- `get_today` v3 (signature เดิม): เพิ่ม `nearest_reward {id, title, cost, icon_key}` = รางวัลที่ยังแลกได้ ราคาต่ำสุดที่ ≥ balance ถ้าไม่มีให้ใช้ราคาต่ำสุด; null ถ้าไม่มีรางวัล
- `check_ledger` v3 (C7)
- Test `0004_rewards.test.sql`: แถว 0004 ของ §10 + ข้อ 4 ของ §11 + `get_coin_history` (label ของงานที่ลบแล้ว, แบ่งหน้าด้วย `p_before`, ยอด earned/spent สุทธิหลัง reversal)

## Step 3.2 — หน้ารางวัล (Size: M)
ตาม `Rewards.dc.html`:
- แผง Coins คงเหลือ (72px) + "ได้มาทั้งหมด" / "ใช้แลกไปแล้ว" จาก `get_coin_history`
- ร้านรางวัล: การ์ดไอคอน (6 ไอคอนในดีไซน์: cup, play, game, moon, bag, food → `icon_key`), ป้ายชนิด (แลกได้เรื่อย ๆ / ครั้งเดียว / เหลือ N ครั้ง / แลกครบแล้ว), แถบ Coins เทียบราคา, ปุ่ม "แลกรางวัล" → ขั้นยืนยันในการ์ด "ใช้ X Coins แลก?" → `redeem_reward`; Coins ไม่พอ → ปุ่มแสดง "ขาดอีก N" (disabled) และยอดติดลบแสดงชัด
- แก้ไข/ซ่อนรางวัล (archive) จากเมนูของการ์ด; เติมจำนวนของแบบจำกัดได้ (UPDATE `stock_remaining`)
- ฟอร์ม "เพิ่มรางวัล": ชื่อ, ราคา, แลกได้ (เรื่อย ๆ / ครั้งเดียว / จำกัดจำนวน + จำนวน), ไอคอน → INSERT ตรง
- "ประวัติ Coins": 7 รายการล่าสุด + ปุ่ม "ดูเพิ่ม" (แบ่งหน้าด้วย `p_before`) สีบวก `#1F6B66` ลบ = `--ink`
- error: `insufficient_coins` → "Coins ไม่พอ ขาดอีก N", `reward_sold_out` → "รางวัลนี้แลกครบแล้ว", `reward_archived` → "รางวัลนี้ถูกซ่อนแล้ว" แล้ว refetch

## Step 3.3 — หน้าวันนี้: รางวัลที่ใกล้แลกได้ (Size: S)
แผงในคอลัมน์ขวาตาม `Main.dc.html` ใช้ `nearest_reward` + balance แสดงแถบความคืบหน้า และลิงก์ไปหน้ารางวัล (ไม่มีปุ่มแลกในหน้าวันนี้ เพื่อให้การแลกผ่านขั้นยืนยันที่เดียว — ต่างจาก prototype)

## Definition of done
- build / test / db:test ผ่าน · `check_ledger()` = 0
- ทดสอบมือ: แลกตอน Coins พอดีราคา; แลกพร้อมกันสองแท็บตอน Coins พอครั้งเดียว → สำเร็จครั้งเดียว; รางวัลครั้งเดียวแลกซ้ำไม่ได้; ยกเลิกติ๊กงานหลังแลกจนติดลบ → แลกต่อไม่ได้จนยอดพอ
- อัปเดต Progress · รายงาน · บอกผู้ใช้ให้สำรองข้อมูลแล้ว `db push` · หยุด
