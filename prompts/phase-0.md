# Phase 0 — โครงโปรเจกต์ + ฐานข้อมูลชุดแรก + Login + โครงหน้าแอป

อ่าน `CLAUDE.md` ให้จบก่อน แล้วอ่าน `docs/backend.md` หัวข้อ 2.0, 2.1 (profiles), 2.2, 4.1–4.2, 5.0 (รูปแบบ error), 7, 10, 11 และ `docs/design/Login.dc.html`, `docs/design/Main.dc.html` (เพื่อดูเมนูและฉากหลัง)
ทำ **Phase 0 เท่านั้น** แล้วหยุดรายงาน

## Step 0.0 — ตรวจเครื่อง (ถ้าไม่ผ่านข้อใด ให้หยุดแล้วบอกวิธีแก้)
- `node -v` ≥ 20, `git --version`
- Docker Desktop เปิดอยู่: `docker info` ต้องไม่ error
- โฟลเดอร์ปัจจุบันคือ `PROJECT612` และมี `CLAUDE.md`, `docs/`, `prompts/` อยู่แล้ว — **ห้ามลบหรือเขียนทับไฟล์เหล่านี้** (ไฟล์ `quest-life-backend.md` และ `quest-life-backend_1.md` ที่ root เป็นของผู้ใช้ ปล่อยไว้)

## Step 0.1 — Scaffold + deploy pipeline (Size: S)
1. สร้าง Vite react-ts ในโฟลเดอร์ปัจจุบัน (ถ้า `npm create vite` ไม่ยอมเพราะโฟลเดอร์ไม่ว่าง ให้สร้างใน temp แล้วย้ายไฟล์เข้ามา ห้ามลบไฟล์เดิม)
2. ติดตั้งตาม `CLAUDE.md` ข้อ 2: tailwind v4 + `@tailwindcss/vite`, `react-router`, `@supabase/supabase-js`, `@tanstack/react-query`, `vite-plugin-pwa`, `vitest`, `supabase` (devDependency)
3. `vite.config.ts`: `base: '/quest-life/'`, PWA manifest (name "Quest Life", short_name "Quest", theme_color `#24726D`, background_color `#EBE9EE`, display standalone, ไอคอน placeholder 192/512 วงกลมสีเหรียญ `#E9A23B` + เครื่องหมายถูก)
4. สร้างโครงโฟลเดอร์ตาม `CLAUDE.md` ข้อ 3 (ไฟล์ว่าง/`index.ts` พอ)
5. scripts: `dev`, `build`, `preview`, `test` (vitest run), `db:start` (`supabase start`), `db:reset` (`supabase db reset`), `db:test` (`supabase test db`), `db:types` (`supabase gen types typescript --local > src/lib/database.types.ts`)
6. `.github/workflows/deploy.yml`: push `main` → `npm ci` → `npm run build` (env `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` จาก GitHub secrets) → `actions/upload-pages-artifact` → `actions/deploy-pages`
7. `.gitignore` รวม `.env*` (ยกเว้น `.env.example`), `backup/`, `supabase/.temp`; `git init` + commit แรก

## Step 0.2 — Supabase local + migration `0001_foundation.sql` (Size: M)
1. `npx supabase init` แล้ว `npx supabase start` เอาค่า API URL + anon key จาก `npx supabase status -o env` ใส่ `.env.local` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`) และทำ `.env.example`
2. เปิด extension `pgtap` ใน migration (`create extension if not exists pgtap with schema extensions;`)
3. `supabase/migrations/0001_foundation.sql` ตาม `docs/backend.md`:
   - schema `app_private` (REVOKE ทุกสิทธิ์จาก `anon`, `authenticated`, `PUBLIC`)
   - `app_private.touch_updated_at()` trigger function
   - `public.is_valid_settings(jsonb)` IMMUTABLE ตรวจ key/ค่าทั้ง 6 ตัว (§2.1 profiles) และค่า default ของ `settings`
   - ตาราง `profiles` + RLS (SELECT ของตัวเอง, UPDATE เฉพาะคอลัมน์ `display_name, settings`) + column GRANT
   - trigger `on_auth_user_created` (เรียบง่ายที่สุด)
   - ฟังก์ชัน period ทั้งชุด §4.1: `period_day_pure`, `period_day`, `period_key_pure`, `period_key`, `period_bounds` (signature ตามเอกสาร ห้ามเปลี่ยนภายหลัง)
   - helper `app_private.raise_error(code text, detail jsonb default '{}')` สำหรับ `RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE=code, DETAIL=detail::text`
4. `supabase/tests/0001_foundation.test.sql` (pgTAP):
   - period vectors ทั้งตาราง §4.2 + ขอบ 03:59/04:00 + ISO W53→W01
   - signup แล้วมี profile อัตโนมัติ; settings ผิดรูปถูก CHECK ปฏิเสธ
   - helper `tests.as_user(uuid)` (`set local role authenticated; set local request.jwt.claims = ...`) แล้วทดสอบว่า user B อ่าน/แก้ profile ของ A ไม่ได้ และ `anon` อ่านไม่ได้
   - **ข้อ 9 ของ §11**: ฟังก์ชัน DEFINER ทำงานได้จริงภายใต้ FORCE RLS เมื่อเรียกในฐานะ `authenticated` — ถ้าไม่ได้ ให้แก้ตามทาง (ก)/(ข) ใน §7 แล้วเขียนผลที่เลือกลง `docs/backend.md` §7
   - **ข้อ 10 ของ §11**: ไม่มีชื่อฟังก์ชันซ้ำใน schema `public`; ทุก DEFINER มี `search_path=` ใน `proconfig`
5. `npm run db:reset && npm run db:test` ต้องผ่าน แล้ว `npm run db:types`

## Step 0.3 — AppShell + UI kit + Login + เส้นทางทั้งหมด (Size: M)
1. `src/index.css`: CSS variables + ฟอนต์ + `.glass` / `.pane` ตาม `CLAUDE.md` ข้อ 5 (light เท่านั้นใน phase นี้ แต่ประกาศชื่อ token ให้รองรับ dark ภายหลัง)
2. `components/layout/AppShell.tsx`: ฉากหลังท้องฟ้า (p = 0.25 คงที่ใน phase นี้), ดวงอาทิตย์, แสงเขียวมุมซ้ายล่าง, แสงตามเมาส์ (CSS variable), เมนูกระจก 8 รายการพร้อมไอคอนจาก `Main.dc.html`, `aria-current="page"` บนหน้าปัจจุบัน, ซ้อนเป็นแถวบนจอแคบ
3. `components/ui/`: `Glass`, `Button` (primary/secondary/danger, สูง ≥44px, disable ระหว่าง loading), `IconButton` (บังคับ `aria-label`), `Field` (label + input + error), `Segmented`, `Switch` (`role="switch"`), `CoinBadge`, `CoinFloat` ("+15" ลอย 1.3s), `Dialog` (focus trap, Esc ปิด, `role="dialog"`), `Toast`
4. `lib/supabase.ts`, `lib/api/errors.ts` (ข้อความไทยครบทุกรหัสใน §5.0 + 23505 "ชื่อซ้ำ", 23503, 23514), `lib/api/rpc.ts` (`callRpc` ตาม `CLAUDE.md` ข้อ 4 — ยังไม่มี RPC ให้เรียก แต่เขียนและทดสอบด้วย vitest โดย mock supabase: request_id เดิมตอน retry, ไม่ retry เมื่อได้รหัส error จาก DB, retry ≤ 3 เมื่อ network error), `lib/format.ts` (วันที่ไทย พ.ศ., เดือนย่อ, นาที→"1 ชม. 30 นาที")
5. หน้า Login ตาม `Login.dc.html`: สลับ เข้าสู่ระบบ/สมัครสมาชิก, แสดง/ซ่อนรหัสผ่าน, ตรวจอีเมลและรหัสผ่าน ≥ 8 ตัว (ตอนสมัคร), ข้อความ error ไทยจาก Supabase Auth (อีเมลหรือรหัสผ่านไม่ถูกต้อง, สมัครไม่ได้เพราะปิดรับสมัคร → "ยังไม่เปิดรับสมัครสมาชิก")
6. Route guard: ยังไม่ login → `/login`; login แล้วเข้า `/login` → `/`; ปุ่มออกจากระบบชั่วคราวในเมนู (ย้ายไปหน้าตั้งค่าใน Phase 6)
7. Routes: `/` วันนี้, `/calendar`, `/quests`, `/goals`, `/rewards`, `/board`, `/stats`, `/settings` — ทุกหน้ายังเป็นแผงกระจก "เร็ว ๆ นี้" พร้อมหัวข้อหน้า
8. `QueryClient` ตั้ง `refetchOnWindowFocus: true`, `retry: 1` สำหรับ query

## Step 0.4 — เอกสารขั้นตอนของผู้ใช้ (Size: S)
เขียน `docs/SETUP.md` เป็นขั้นตอนเรียงลำดับ (ภาษาไทย ทำตามได้ทีละข้อ):
1. ติดตั้ง/เปิด Docker Desktop (WSL2) — ตรวจด้วย `docker info`
2. สร้าง Supabase project ใหม่ (ภูมิภาค Singapore), เปิด Authentication → Email, **ปิด "Confirm email"**, ตั้ง Site URL `https://<username>.github.io/quest-life/`
3. `npx supabase login` แล้ว `npx supabase link --project-ref <ref>`
4. `npx supabase db push` (ส่ง migration ขึ้น project จริง)
5. เปิดเว็บ (local หรือ GitHub Pages) สมัครบัญชีของตัวเอง แล้ว **ปิด "Allow new users to sign up"**
6. สร้าง GitHub repo `quest-life`, ใส่ secrets `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (ของ project จริง), Settings → Pages → Source: GitHub Actions, แล้ว `git push`
7. ทดสอบ: login ได้บนมือถือและคอม, Add to Home Screen ได้
8. วิธีสำรองข้อมูล (ทำหลัง Phase 1 และก่อนทุก `db push` ที่เปลี่ยนข้อมูล): `npx supabase db dump --linked -f backup/YYYY-MM-DD.sql` และ `npx supabase db dump --linked --data-only -f backup/YYYY-MM-DD-data.sql`

## Definition of done
- `npm run build`, `npm run test`, `npm run db:test` ผ่าน
- รัน `npm run dev` แล้ว: สมัคร/login บน Supabase local ได้, เห็นเมนู 8 หน้าและฉากหลังตามดีไซน์, เปลี่ยนหน้าได้
- อัปเดต Progress ใน `docs/plan.md`: Phase 0 = "โค้ดเสร็จ รอผู้ใช้ทำ SETUP.md"
- รายงานตาม `CLAUDE.md` ข้อ 8 แล้วหยุด ห้ามเริ่ม Phase 1
