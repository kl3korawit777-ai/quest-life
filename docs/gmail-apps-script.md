# เชื่อม Gmail กับกล่องจดหมายใน Quest Life

สคริปต์นี้รันในบัญชี Google ของคุณเอง ส่ง **ผู้ส่ง หัวข้อ เวลา และเนื้อความช่วงต้น** ของอีเมลในกล่องขาเข้าช่วง 24 ชั่วโมงล่าสุด (ไม่เกิน 50 รายการ) เพื่อให้ Stella สรุป เซิร์ฟเวอร์ตัดลิงก์ ที่อยู่อีเมลในเนื้อความ และเลขยาว (เช่น OTP) ก่อนเก็บ

Google จะขอสิทธิ์เข้าถึง Gmail แบบเต็ม (ข้อจำกัดของ `GmailApp`) แม้โค้ดนี้จะอ่านอย่างเดียว จึงควรใช้โค้ดด้านล่างตามนี้เท่านั้น และอย่าแชร์โปรเจกต์สคริปต์ให้คนอื่น

## ขั้นตอน
1. ใน Quest Life ไปที่ ตั้งค่า → กล่องจดหมาย → **สร้าง token** แล้วคัดลอก (แสดงครั้งเดียว)
2. เปิด https://script.google.com → New project แล้ววางโค้ดด้านล่างแทนของเดิม
3. Project Settings (รูปเฟือง) → Script Properties → เพิ่มชื่อ `QUEST_TOKEN` ค่าเป็น token ที่คัดลอก
4. กลับไปหน้าโค้ด เลือกฟังก์ชัน `setup` แล้วกด Run และอนุญาตสิทธิ์

`setup` จะส่งครั้งแรกทันที และตั้งให้ส่งทุกชั่วโมง ต้องเปิด “ให้ Stella สรุปอีเมล” ในหน้าตั้งค่าด้วย

```javascript
const INGEST_URL = 'https://cbkrgeinygjocywxmmjy.supabase.co/functions/v1/ingest'

function sendUnread() {
  const token = PropertiesService.getScriptProperties().getProperty('QUEST_TOKEN')
  const items = GmailApp.search('in:inbox newer_than:1d', 0, 50).map((thread) => {
    const messages = thread.getMessages()
    const last = messages[messages.length - 1]
    return {
      thread_id: thread.getId(),
      sender: last.getFrom(),
      subject: thread.getFirstMessageSubject(),
      sent_at: last.getDate().toISOString(),
      body: last.getPlainBody().slice(0, 1000),
    }
  })
  const res = UrlFetchApp.fetch(INGEST_URL, {
    method: 'post',
    contentType: 'application/json',
    headers: { 'x-ingest-token': token },
    payload: JSON.stringify({ items }),
    muteHttpExceptions: true,
  })
  Logger.log(res.getResponseCode() + ' ' + res.getContentText())
}

function setup() {
  ScriptApp.getProjectTriggers().forEach((t) => ScriptApp.deleteTrigger(t))
  ScriptApp.newTrigger('sendUnread').timeBased().everyHours(1).create()
  sendUnread()
}
```

## เลิกใช้
กด **เพิกถอน token** ในหน้าตั้งค่า แล้วลบโปรเจกต์ใน script.google.com
