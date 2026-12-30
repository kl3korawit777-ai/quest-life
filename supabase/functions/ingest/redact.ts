// ตัดสิ่งที่ไม่ควรเก็บ/ส่งต่อออกจากข้อความอีเมล: ลิงก์ อีเมล และเลขยาว (OTP, เลขบัญชี) — เว้นปีไว้
export function redact(text: unknown, max: number): string {
  return String(text ?? '')
    .replace(/(?:https?:\/\/|www\.)\S+/gi, '[ลิงก์]')
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[อีเมล]')
    .replace(/\d{3}[ -]\d{3,}(?:[ -]\d+)*/g, '[ตัวเลข]')
    .replace(/(?<!\d)(?!(?:19|20|25)\d\d(?!\d))\d{4,}/g, '[ตัวเลข]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
}
