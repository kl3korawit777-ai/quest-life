export const URL_MAX = 300

/** ไฟล์ .html ในโปรเจกต์ (public/apps/) — ตรงกับ CHECK ใน migration 0011 */
const LOCAL_HTML = /^apps\/[A-Za-z0-9_-][A-Za-z0-9._-]*\.html$/
const LOCAL_HTML_INPUT = /^(?:\.\/|\/)?(?:public\/)?(apps\/[^/\s]+\.html)$/i

export type NormalizedUrl = { ok: true; url: string } | { ok: false; message: string }

/** เติม https:// ให้ถ้าไม่มี scheme; รับเฉพาะ https (ตรงกับ CHECK ของ app_links.url) */
export function normalizeUrl(input: string): NormalizedUrl {
  const raw = input.trim()
  const invalid = { ok: false as const, message: 'ลิงก์ไม่ถูกต้อง' }
  if (!raw) return { ok: false, message: 'ใส่ลิงก์ก่อน' }
  if (/\s/.test(raw)) return invalid
  const local = LOCAL_HTML_INPUT.exec(raw)
  if (local) return LOCAL_HTML.test(local[1]) ? { ok: true, url: local[1] } : invalid
  const hasScheme = /^[a-z][a-z0-9+.-]*:(?!\d)/i.test(raw)
  const full = hasScheme ? raw : `https://${raw}`
  if (!/^https:\/\//i.test(full)) return { ok: false, message: 'ใช้ได้เฉพาะลิงก์ https://' }
  let parsed: URL
  try {
    parsed = new URL(full)
  } catch {
    return invalid
  }
  if (!parsed.hostname.includes('.') && parsed.hostname !== 'localhost') return invalid
  const url = `https://${full.slice('https://'.length)}`
  if (url.length > URL_MAX) return { ok: false, message: `ลิงก์ยาวเกิน ${URL_MAX} ตัวอักษร` }
  return { ok: true, url }
}

/** ค่าที่ใส่ใน href: https ใช้ตามเดิม, พาธ apps/… ต่อกับ base ของเว็บ (GitHub Pages: /quest-life/) */
export function linkHref(url: string): string {
  return url.startsWith('https://') ? url : `${import.meta.env.BASE_URL}${url}`
}

/** hostname + path สั้น ๆ สำหรับแสดงผล */
export function displayHost(url: string, max = 40): string {
  let text = url
  try {
    const u = new URL(url)
    text = u.hostname + (u.pathname === '/' ? '' : u.pathname.replace(/\/$/, ''))
  } catch {
    /* แสดงตามเดิม */
  }
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}
