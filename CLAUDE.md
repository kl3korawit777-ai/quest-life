# Quest Life — กติกากลางสำหรับ Claude Code

แอป to-do + เควสทำซ้ำ + Coins แลกรางวัล + บันทึกชั่วโมง + กระดานให้กำลังใจ + เป้าหมาย สำหรับผู้ใช้คนเดียว (นักเรียน ม.ปลาย) บนมือถือ, iPad และคอม
ไฟล์นี้คือกติกาที่ใช้ทุก phase อ่านให้จบก่อนเริ่มงานทุกครั้ง แล้วทำตาม prompt ของ phase ใน `prompts/`

## 1. แหล่งความจริง (อ่านตามลำดับนี้ ถ้าขัดกันให้ไฟล์ที่อยู่สูงกว่าชนะ)

1. `prompts/phase-N.md` ของ phase ที่ทำอยู่ — ขอบเขตและ Definition of done
2. `docs/backend.md` — **schema, RLS, RPC, รหัส error, ลำดับ migration** (อนุมัติแล้ว ห้ามเปลี่ยนเอง)
3. `docs/plan.md` — แผนรวม, decision log, Always / Never
4. `docs/design/*.dc.html` — ดีไซน์ที่อนุมัติแล้ว (ดู `docs/design/README.md`) ใช้เป็นสเปกหน้าตา: สี ระยะ ขนาดตัวอักษร ข้อความ อ่านจากซอร์สได้ตรง ๆ ไม่ต้องรัน

ถ้าเจอสิ่งที่เอกสารไม่ได้ระบุ หรือทำตามเอกสารไม่ได้จริง: **หยุด แล้วรายงานพร้อมทางเลือกที่แนะนำ** ห้ามเดาแล้วทำต่อในเรื่องที่ย้อนกลับยาก (schema, RPC signature, การลบข้อมูล)

## 2. Stack (ล็อกแล้ว)

| ส่วน | ใช้ |
|---|---|
| Runtime | Node 20 ขึ้นไป, npm |
| Frontend | Vite + React + TypeScript (`strict: true`) |
| Style | Tailwind CSS v4 ผ่าน `@tailwindcss/vite` + CSS variables (ข้อ 5) |
| Routing | React Router `createHashRouter` (GitHub Pages ไม่รองรับ path routing) |
| Data | `@supabase/supabase-js` v2 + `@tanstack/react-query` v5 |
| PWA | `vite-plugin-pwa` |
| Test (TS) | `vitest` |
| Database | Supabase (Postgres + RLS + RPC) พัฒนาบน **Supabase local ผ่าน Docker Desktop**; CLI ใช้เป็น devDependency เรียกด้วย `npx supabase ...` |
| Server | Supabase Edge Functions (Deno) เฉพาะผู้ช่วย AI; secret เช่น `ANTHROPIC_API_KEY` อยู่ใน Supabase secrets เท่านั้น |
| Test (DB) | pgTAP ผ่าน `npx supabase test db` |
| Deploy | GitHub Pages ผ่าน GitHub Actions, Vite `base: '/quest-life/'` |

ห้ามเพิ่ม dependency นอกตารางนี้โดยไม่บอกเหตุผลในรายงาน (ไลบรารีเล็กสำหรับ UI เช่น `clsx` ได้ แต่ห้ามไลบรารี state/animation/chart ใหญ่ — กราฟในหน้าสถิติทำด้วย CSS/SVG เอง)

## 3. โครงโฟลเดอร์

```
src/
  main.tsx, router.tsx
  lib/
    supabase.ts            client เดียวของทั้งแอป
    api/
      rpc.ts               callRpc(): ใส่ request_id, retry, แปลง error
      errors.ts            รหัส error → ข้อความไทย (ครบทุกรหัสใน docs/backend.md §5.0)
      queries.ts           query keys + hooks (useToday, useMonth, ...)
    format.ts              วันที่ไทย (พ.ศ.), ตัวเลข, นาที→ชม.
  components/
    ui/                    Glass, Button, IconButton, Field, Segmented, Switch, CoinBadge, CoinFloat, Toast, Dialog, Icon
    layout/                AppShell (พื้นหลังท้องฟ้า + แสงตามเมาส์ + เมนู), Sky
  features/
    auth/ today/ tasks/ quests/ timer/ calendar/ goals/ rewards/ board/ stats/ settings/
supabase/
  migrations/NNNN_name.sql
  tests/NNNN_name.test.sql
  functions/ai/          Edge Function ผู้ช่วย AI Stella (logic.ts ทดสอบด้วย vitest)
  functions/ingest/      รับข้อมูลจากแหล่งภายนอกด้วย token (Gmail)
docs/  prompts/
```

## 4. กติกาการเข้าถึงข้อมูล (สำคัญที่สุด)

- **ทุกอย่างที่เปลี่ยน Coins, log, timer, stock หรือสถานะสำเร็จ ต้องเรียก RPC** ตาม `docs/backend.md` §5 ห้าม insert/update ตาราง `ledger`, `quest_logs`, `quest_completions`, `active_timers`, `redemptions` หรือคอลัมน์ `completed_at`/`done_at` ตรง ๆ (DB ก็ปฏิเสธอยู่แล้ว)
- `callRpc(name, args)` สร้าง `p_request_id = crypto.randomUUID()` **หนึ่งตัวต่อหนึ่งการกด** และใช้ตัวเดิมเมื่อ retry จากเน็ตหลุด (สูงสุด 3 ครั้ง, backoff 300/900/2000 ms) ห้ามสร้างใหม่ตอน retry
- Error จาก RPC: อ่าน `error.message` เป็นรหัส แปลงผ่าน `errors.ts` รหัสที่ไม่รู้จัก → ข้อความทั่วไป "มีบางอย่างผิดพลาด ลองใหม่อีกครั้ง"
- `already_completed` / `not_completed` = ข้อมูลเปลี่ยนจากอีกเครื่อง ไม่ต้องโชว์ error ให้ refetch เงียบ ๆ
- หลังทุก mutation: `invalidateQueries` ของหน้าที่เกี่ยวข้อง และตั้ง `refetchOnWindowFocus: true` ห้ามใช้ Supabase realtime
- ปุ่มที่เรียก RPC ต้อง disable ระหว่างรอ response (กันกดรัว)
- **ห้ามมี logic ว่าเควสไหนถึงรอบ / period key / "วันนี้" ใน TypeScript** ให้ใช้ค่าที่ `get_today` / `get_month` / `get_stats` ส่งมาเท่านั้น
- CRUD ตรงทำได้เฉพาะตารางและคอลัมน์ที่ `docs/backend.md` §2.2 อนุญาต (เช่น ชื่อ/สี category, ตำแหน่งโน้ตบนกระดาน)
- ห้ามมี `service_role` key ในโค้ดฝั่ง client ใช้ publishable/anon key เท่านั้น

## 5. ดีไซน์ (Tide glass)

**ฟอนต์** (Google Fonts): Anuphan 400/500/600/700 สำหรับข้อความไทยทั้งหมด · Bricolage Grotesque สำหรับตัวเลขใหญ่ (Coins, เวลา, สถิติ) พร้อม `font-variant-numeric: tabular-nums` · Mali 500/600 เฉพาะข้อความบนโน้ตในกระดาน

**CSS variables** (ประกาศใน `:root` และ `[data-theme="dark"]`):

| token | light | dark |
|---|---|---|
| `--ink` | `#13303A` | `#E8F0F2` |
| `--ink-soft` | `#3F5965` | `#B5C4CC` |
| `--accent` (ผู้ใช้เลือกได้ 6 สี: `#24726D` `#4256B8` `#7A4FB0` `#B0524F` `#9A6A12` `#3F5965`) | `#24726D` | เดียวกัน |
| `--coin` / `--coin-deep` | `#E9A23B` / `#C7832A` | เดียวกัน |
| `--timer` / `--timer-on` | `#5B6FD1` / `#3A4FB0` | เดียวกัน |
| `--danger` | `#8E3B3B` | `#F2A3A3` |
| `--glass-alpha` (ผู้ใช้ปรับ 0.25–0.80) | `0.5` | ใช้ `alpha × 0.25` บนพื้นขาว |
| ท้องฟ้า | ไล่ตามความคืบหน้าเควสวันนี้ (ข้อล่าง) | `#1B2742 → #2A3B57` คงที่ |

**สีหมวดเริ่มต้น**: ชีววิทยา `#2E8C86`, ฟิสิกส์ `#5B6FD1`, เคมี `#7A63C4`, ภาษาอังกฤษ `#C25D78`, สุขภาพ `#D08A2E` (สีหมวดใช้เป็นจุดสี/แถบเท่านั้น ห้ามใช้เป็นสีตัวอักษร)

**กระจก** `.glass`: `background: rgba(255,255,255,var(--glass-alpha)); backdrop-filter: blur(22px) saturate(150%)` (+ `-webkit-`), ขอบ `1px rgba(255,255,255,.7)`, `box-shadow: inset 0 1px 0 rgba(255,255,255,.9), 0 24px 48px -32px rgba(19,48,58,.45)` · แผงใหญ่มุม 28px, การ์ดย่อยข้างใน (`.pane`: `rgba(255,255,255,.42)`, ไม่มีเงา) มุม 18px, ปุ่ม/ช่องกรอก 14px

**ฉากหลัง (AppShell)** มีทุกหน้า: (1) ท้องฟ้า linear-gradient บน→ล่าง (2) ดวงอาทิตย์ radial สีอำพัน ~620px ที่ `left: 58%` (3) แสงเขียวอมฟ้าจาง ๆ มุมซ้ายล่าง (4) แสงตามเมาส์ `radial-gradient(340px circle at var(--mx) var(--my), rgba(255,255,255,.55), transparent 70%)` อัปเดต CSS variable ตรงใน `pointermove` (ห้ามทำผ่าน React state)
- หน้าวันนี้: `p = เควสครบ / เควสทั้งหมดของวันนี้` จาก `get_today` → ฟ้าบน `mix(#C3CCE4, #9BD6CF, p)` ล่าง `mix(#E7E4EF, #F5F8EC, p)`, ดวงอาทิตย์ `top: (86 − 66p)%` ความเข้ม `0.28 + 0.5p`, transition 1.4–1.6s
- หน้าอื่น: ใช้ค่า p ล่าสุดของวันนี้ที่ cache ไว้ (ถ้าไม่มีใช้ p = 0.25)
- หน้าเข้าสู่ระบบ: พระอาทิตย์อยู่ขอบล่างกลางจอ (ดู `Login.dc.html`)

**Layout**: max-width 1340px, padding 24px · จอกว้าง = เมนูกระจกซ้าย (~200px) + เนื้อหา; ใช้ `flex-wrap` ให้ซ้อนเป็นคอลัมน์เดียวบนจอแคบ · เมนู 8 รายการตามลำดับ: วันนี้, ปฏิทิน, เควส, เป้าหมาย, รางวัล, กระดาน, สถิติ, ตั้งค่า (ไอคอนเส้น SVG ดู path ในไฟล์ดีไซน์)

**กลิ่นเกม**: ได้/เสีย Coins → ข้อความ "+15" ลอยขึ้นเหนือยอด Coins 1.3s และตัวเลขขยาย 1.06 ชั่วครู่ · ปุ่มยุบ `scale(.94)` ตอนกด · ห้ามใช้ fade-in ทุก section ตอนโหลดหน้า

## 6. Accessibility และข้อความ

- ปุ่มเป็น `<button>`, ลิงก์เป็น `<a>`/`<Link>` ห้าม onClick บน div/span · ปุ่มสูงอย่างน้อย 44px · ปุ่มไอคอนต้องมี `aria-label` ภาษาไทย · มี focus ring ชัด (`outline: 2px solid var(--ink)`)
- ทุกช่องกรอกมี `<label>` · ข้อความผิดพลาดใช้ `role="alert"` หรือ `role="status"`
- `prefers-reduced-motion: reduce` → ปิด animation/transition ทั้งหมด
- Contrast ตัวอักษร ≥ 4.5:1 บนกระจก
- ข้อความ UI ภาษาไทย ใช้คำเดียวกับในดีไซน์ ปุ่มบอกสิ่งที่เกิดขึ้น ("ติดโน้ต", "แลกรางวัล", "เพิ่มเป้าหมาย") ห้าม emoji ใน UI (สติกเกอร์เป็น SVG)
- วันที่แสดงแบบไทย: "อาทิตย์ 6 ธันวาคม", "20 ธ.ค. 2569"

## 7. Database / migration

- ทำตาม `docs/backend.md` ทุกข้อ: `REVOKE ALL` ก่อน `GRANT`, `ENABLE` + `FORCE ROW LEVEL SECURITY`, ฟังก์ชัน `SECURITY DEFINER` ต้องมี `SET search_path = ''` และ qualify ชื่อทุกตัว (`public.`, `app_private.`, `auth.`)
- Migration แบบ additive เท่านั้น · **signature ของ RPC ล็อกตั้งแต่ครั้งแรก** (ชื่อ ลำดับ ชนิด default) เวอร์ชันถัดไปใช้ `CREATE OR REPLACE` กับ signature เดิมเท่านั้น
- ทุก migration ต้องมีไฟล์ test คู่กันใน `supabase/tests/` และผ่าน `npx supabase db reset && npx supabase test db` บน local ก่อน commit
- **ห้ามรัน `npx supabase db push` หรือแก้ฐานข้อมูลจริงเอง** ให้เขียนคำสั่งไว้ในรายงาน ผู้ใช้รันเองหลังสำรองข้อมูล (`docs/backend.md` §10)

## 8. Git และการรายงาน

- ทำงานบน branch `main` ได้ (โปรเจกต์ส่วนตัว) commit แยกตาม step: `phase-N.step: สิ่งที่ทำ` (ภาษาไทยได้)
- **ห้าม `git push`** ผู้ใช้ push เอง
- ห้าม commit `.env*` ยกเว้น `.env.example` (ไม่มีค่าจริง)
- จบ phase ต้องรายงาน: (1) ผล `npm run build`, `npm run test`, `npx supabase test db` (2) ไฟล์ที่สร้าง/แก้ (3) สิ่งที่ทำต่างจากเอกสารและเหตุผล (4) ขั้นตอนที่ผู้ใช้ต้องทำเองเรียงลำดับ (5) อัปเดตตาราง Progress ใน `docs/plan.md`
- ทำเฉพาะ phase ที่สั่ง ห้ามทำงานของ phase ถัดไปล่วงหน้า

## 9. Project Hub

โปรเจกต์นี้ชื่อ "quest life" ใน Project Hub (เว็บรวมโปรเจกต์ของผู้ใช้) ช่วยอัปเดตความคืบหน้าที่นั่นด้วย

- สคริปต์: `python "$HOME/.project-hub/hub_agent.py" <คำสั่ง>` รันจาก root ของ repo (ถ้าหาไม่เจอให้ถามผู้ใช้)
- ค่าเชื่อมต่ออยู่ใน `.hub.env` (อยู่ใน `.gitignore`) ห้าม commit และห้ามพิมพ์ token ออกมาในแชทหรือ log
- ก่อนเริ่มงานใหญ่ ให้รัน `status` เพื่อดูว่าขั้นตอนไหนเหลืออยู่
- เมื่อทำงานเสร็จเป็นชิ้น (ฟีเจอร์ใช้ได้ แก้บั๊กสำคัญ หรือ deploy) ให้บันทึก 1 รายการ: `log "สรุปสั้น ๆ ภาษาไทย" [--version vX.Y]` (ใส่ version เฉพาะตอนออกเวอร์ชันจริง)
  - ไม่ต้อง log ทุก commit วันหนึ่งไม่ควรเกิน 2–3 รายการ
  - เขียนในมุมของผลลัพธ์ เช่น "ปฏิทินแสดงเฉพาะเควสที่ระบุวันแล้ว" ไม่ใช่ "แก้ไฟล์ main.py"
- ติ๊ก `done` เฉพาะเมื่อขั้นตอนนั้นใช้งานได้จริงและทดสอบแล้ว ถ้าไม่แน่ใจให้ถามผู้ใช้ก่อน
- ถ้างานไม่ตรงกับขั้นตอนที่มีอยู่ ให้เสนอ `add-milestone` แล้วรอผู้ใช้ตอบก่อนเพิ่ม
- `set web_url=...` / `set github_url=...` ได้เมื่อ deploy หรือสร้าง repo ใหม่ ส่วน `status` และวันที่ต้องถามผู้ใช้ก่อนเปลี่ยน
- ถ้าคำสั่งผิดพลาด ให้แจ้งผู้ใช้แล้วทำงานหลักต่อ ห้ามลองซ้ำวนไปเรื่อย ๆ
