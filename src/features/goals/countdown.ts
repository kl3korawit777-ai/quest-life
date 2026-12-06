export interface Countdown {
  text: string
  tone: 'ok' | 'soon' | 'today' | 'late' | 'none'
  /** จำนวนวันที่เหลือ (ลบ = เลยกำหนด) null = ไม่กำหนดวัน — ใช้เรียงลำดับ */
  days: number | null
}

/** YYYY-MM-DD → จำนวนวันนับจาก epoch (UTC; ไม่ผูกกับเขตเวลาเครื่อง) */
export function dayNumber(ymd: string): number {
  const [y, m, d] = ymd.split('-').map(Number)
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000)
}

/** ป้ายนับถอยหลัง: `day` ต้องเป็น "วันนี้" ที่เซิร์ฟเวอร์ส่งมา (get_today.day) ไม่ใช่นาฬิกาเครื่อง */
export function countdown(day: string, due: string | null): Countdown {
  if (!due) return { text: 'ไม่กำหนดวัน', tone: 'none', days: null }
  const n = dayNumber(due) - dayNumber(day)
  if (n < 0) return { text: `เลยกำหนด ${-n} วัน`, tone: 'late', days: n }
  if (n === 0) return { text: 'ครบกำหนดวันนี้', tone: 'today', days: 0 }
  if (n <= 7) return { text: `อีก ${n} วัน`, tone: 'soon', days: n }
  return { text: `อีก ${n} วัน`, tone: 'ok', days: n }
}

export const TONE_STYLE: Record<Countdown['tone'], { color: string; bg: string }> = {
  ok: { color: '#1F5F5A', bg: 'rgba(82,168,160,0.16)' },
  soon: { color: '#8A4F0E', bg: 'rgba(233,162,59,0.2)' },
  today: { color: '#8A4F0E', bg: 'rgba(233,162,59,0.2)' },
  late: { color: 'var(--danger)', bg: 'var(--danger-bg)' },
  none: { color: 'var(--ink-soft)', bg: 'var(--track)' },
}
