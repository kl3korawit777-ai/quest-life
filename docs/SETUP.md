# SETUP — ขั้นตอนที่ผู้ใช้ต้องทำเอง (Phase 0)

ทำตามลำดับ ทีละข้อ คำสั่งทั้งหมดรันใน PowerShell ที่โฟลเดอร์โปรเจกต์ (`PROJECT612`)

## 1. Docker Desktop (สำหรับทดสอบฐานข้อมูลบนเครื่อง)
ติดตั้งและเปิด Docker Desktop (WSL2) แล้วตรวจว่าใช้งานได้:

```powershell
docker info
```

ต้องเห็นส่วน `Server:` ไม่ขึ้น error

## 2. สร้าง Supabase project (ทำใน dashboard)
1. สร้าง project ใหม่ ภูมิภาค **Singapore**
2. Authentication → Sign In / Providers → Email → **ปิด "Confirm email"**
3. Authentication → URL Configuration → Site URL = `https://<username>.github.io/quest-life/`
4. สร้างบัญชีของตัวเองก่อน (ข้อ 5 จะปิดการสมัคร): Authentication → Users → Add user → Create new user → ติ๊ก Auto Confirm User

## 3. เชื่อม CLI กับ project

```powershell
npx supabase login
```

```powershell
npx supabase link --project-ref <project-ref>
```

(`project-ref` คือส่วนหน้า `.supabase.co` ของ Project URL)

## 4. ส่ง migration ขึ้น project จริง
ทดสอบบน local ให้ผ่านก่อน:

```powershell
npm run db:start
```

```powershell
npm run db:reset
```

```powershell
npm run db:test
```

แล้วสำรองข้อมูล (ข้อ 8) ก่อน push:

```powershell
npx supabase db push
```

## 5. ปิดการสมัครสาธารณะ
เปิดเว็บ (local หรือ GitHub Pages) ล็อกอินด้วยบัญชีตัวเอง แล้วไปที่ Authentication → Sign In / Providers → **ปิด "Allow new users to sign up"**
(หลังปิด คนอื่นสมัครไม่ได้ ผู้ใช้เดิมล็อกอินได้ตามปกติ)

## 6. GitHub repo + deploy
1. สร้าง repo ชื่อ `quest-life` (ชื่อต้องตรงกับ `base: '/quest-life/'` ใน `vite.config.ts`)
2. Settings → Secrets and variables → Actions → ใส่ค่า `VITE_SUPABASE_URL` และ `VITE_SUPABASE_ANON_KEY` ของ project จริง (workflow อ่านจาก **Variables** — ค่านี้เป็น publishable key สาธารณะอยู่แล้ว ห้ามใส่ `service_role`)
3. Settings → Pages → Source: **GitHub Actions**
4. push ขึ้น `main` (`git push`) workflow จะ build และ deploy ให้อัตโนมัติ

## 7. ทดสอบหลัง deploy
- ล็อกอินได้ทั้งบนมือถือและคอม
- เมนู 8 หน้าเปลี่ยนหน้าได้ (ตอนนี้ทุกหน้าเป็น "เร็ว ๆ นี้")
- Add to Home Screen / Install app ได้ (ไอคอนเหรียญสีทอง)
- ล็อกอินด้วยบัญชีที่สอง (สร้างใน dashboard ก่อนปิดสมัคร) แล้วเช็กว่าไม่เห็นข้อมูลของกัน

## 8. สำรองข้อมูล (ทำหลัง Phase 1 และก่อนทุก `db push` ที่เปลี่ยนข้อมูล)
เก็บไฟล์ไว้นอก repo สาธารณะ (โฟลเดอร์ `backup/` ถูก `.gitignore` ไว้แล้ว) เปลี่ยน `YYYY-MM-DD` เป็นวันที่จริง:

```powershell
npx supabase db dump --linked -f backup/YYYY-MM-DD.sql
```

```powershell
npx supabase db dump --linked --data-only -f backup/YYYY-MM-DD-data.sql
```
