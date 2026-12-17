# วิธีใช้ prompt ของ Quest Life

ทำทีละ phase ตามลำดับนี้ เปิด Claude Code ในโฟลเดอร์ `PROJECT612` แล้วพิมพ์:

```
ทำตาม prompts/phase-0.md
```

Claude Code อ่าน `CLAUDE.md` เองทุกครั้ง (กติกากลาง: stack, ดีไซน์, กติกาข้อมูล) prompt แต่ละไฟล์บอกเฉพาะขอบเขตของ phase นั้น

| ลำดับ | ไฟล์ | ทำอะไร | ต้องมีก่อน |
|---|---|---|---|
| 0 | `phase-0.md` | โครงโปรเจกต์, Supabase local, ตาราง profiles + ฟังก์ชันวัน, Login, เมนู 8 หน้า | Docker Desktop, Node 20 |
| 1 | `phase-1.md` | หมวดหมู่, งาน, ledger Coins, หน้าวันนี้ส่วนงาน | Phase 0 + ทำ `docs/SETUP.md` ครบ |
| 2 | `phase-2.md` | เควส, บันทึก, จับเวลา, หน้าเควส, ฉากหลังตามความคืบหน้า | Phase 1 |
| — | — | **ลองใช้จริง 2–3 วัน** | |
| 3 | `phase-3.md` | ร้านรางวัล, ประวัติ Coins | Phase 2 |
| 4 | `phase-4.md` | ปฏิทิน | Phase 2 |
| 5 | `phase-5.md` | สถิติ | Phase 2 |
| 6 | `phase-6.md` | ตั้งค่า, ธีมมืด, ขัดเกลา | Phase 1 |
| 7 | `phase-7.md` | กระดาน | Phase 0 (ทำก่อนได้) |
| 8 | `phase-8.md` | เป้าหมาย | Phase 1 |
| 9 | `phase-9.md` | แอปของฉัน: ลิงก์ไปเว็บแอปอื่นใต้เมนูซ้าย (แก้ได้ในตั้งค่า) | Phase 6 |

## หลังจบแต่ละ phase (ทำเอง)
1. อ่านรายงานของ Claude Code และลองตามรายการ "ทดสอบมือ"
2. ถ้ามี migration ใหม่: สำรองข้อมูลก่อน (`docs/SETUP.md` ข้อ 8) แล้ว `npx supabase db push`
3. `git push` → GitHub Pages deploy เอง
4. ถ้าอยากแก้อะไร บอก Claude Code ก่อนสั่ง phase ถัดไป

## ถ้า Claude Code หยุดถาม
แปลว่าเจอเรื่องที่เอกสารไม่ได้ระบุ ตอบตามที่เห็นสมควร หรือส่งคำถามมาถาม Claude ในแชตที่วางแผนไว้ แล้วให้ Claude Code บันทึกคำตอบลง `docs/plan.md` (decision log)
