# เก็บสรุปของ Stella ใน Obsidian (Windows)

สคริปต์ `scripts/obsidian-sync.ps1` ดึงรายงานล่าสุดทุก 30 นาที (และตอนล็อกอิน) เขียนเป็น `<vault>\Quest Life\Stella\yyyy-MM-dd.md` สรุปใหม่ในวันเดียวกันต่อท้ายไฟล์เดิม ไม่เขียนทับ ไม่เก็บแชท

## ติดตั้ง
1. ใน Quest Life ไปที่ ตั้งค่า → Stella → เก็บสรุปใน Obsidian → **สร้าง token** แล้วคัดลอก
2. เปิด PowerShell ในโฟลเดอร์โปรเจกต์ แล้วรัน
   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts\obsidian-sync.ps1 -Setup
   ```
3. กด Enter เพื่อใช้ vault ล่าสุด แล้ววาง token

token อ่านได้เฉพาะรายงานสรุป เก็บแบบเข้ารหัสใน `%USERPROFILE%\.quest-life`

ผลรอบล่าสุดอยู่ใน `%USERPROFILE%\.quest-life\sync.log` ถ้าขึ้น 401 แปลว่า token ถูกสร้างใหม่หรือเพิกถอน ให้รัน `-Setup` อีกครั้ง

## เลิกใช้
```powershell
powershell -ExecutionPolicy Bypass -File scripts\obsidian-sync.ps1 -Uninstall
```
แล้วกด **เพิกถอน token** ในหน้าตั้งค่า
