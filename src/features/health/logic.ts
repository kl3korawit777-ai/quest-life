// คำนวณหน้าสุขภาพ — pure
import type { HealthValues } from '../../../supabase/functions/ai/health'

export const GOALS = { steps: 10000, calories: 300, exercise_minutes: 30 } as const

const cap = (x: number) => Math.max(0, Math.min(1, x))

/** คะแนน 0–100 จากค่าที่มี (ก้าว แคลอรี่ ออกกำลังกาย นอน เครียด); มีน้อยกว่า 2 ค่า → null */
export function healthScore(v: Partial<HealthValues>): number | null {
  const parts: number[] = []
  for (const k of ['steps', 'calories', 'exercise_minutes'] as const) {
    const n = v[k]
    if (n != null) parts.push(cap(n / GOALS[k]))
  }
  const s = v.sleep_minutes
  if (s != null) parts.push(s < 420 ? cap(s / 420) : cap(1 - Math.max(0, s - 540) / 240))
  if (v.stress != null) parts.push(cap(1 - Math.max(0, v.stress - 29) / 71))
  if (parts.length < 2) return null
  return Math.round((parts.reduce((a, b) => a + b, 0) / parts.length) * 100)
}

export function scoreLabel(score: number): string {
  return score >= 85 ? 'ยอดเยี่ยม' : score >= 70 ? 'ดี' : score >= 50 ? 'พอใช้' : 'ควรดูแลเพิ่ม'
}

export function addDays(ymd: string, n: number): string {
  const d = new Date(`${ymd}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export function average(values: readonly (number | null)[]): number | null {
  const have = values.filter((x): x is number => x != null)
  return have.length ? Math.round(have.reduce((a, b) => a + b, 0) / have.length) : null
}

/**
 * ตัดภาพหน้าจอยาวเป็นชิ้น (โมเดลย่อภาพใหญ่จนอ่านไม่ออก)
 * กว้างไม่เกิน 800, ชิ้นละไม่เกิน 1200, ไม่เกิน 8 ชิ้น; คืนขนาดหลังย่อ
 */
export function planTiles(width: number, height: number, maxW = 800, tileH = 1200, maxTiles = 8) {
  const scale = Math.min(1, maxW / width, (tileH * maxTiles) / height)
  const w = Math.max(1, Math.round(width * scale))
  const h = Math.max(1, Math.round(height * scale))
  const tiles = Array.from({ length: Math.min(maxTiles, Math.ceil(h / tileH)) }, (_, i) => ({
    y: i * tileH,
    height: Math.min(tileH, h - i * tileH),
  }))
  return { width: w, height: h, tiles }
}

/** สถิติของช่วง; change = % ที่ค่าเฉลี่ยต่างจากช่วงก่อนหน้า (null เมื่อไม่มีข้อมูลพอ) */
export function periodStats(values: readonly (number | null)[], previous: readonly (number | null)[], met?: (n: number) => boolean) {
  const have = values.filter((x): x is number => x != null)
  const avg = average(values)
  const before = average(previous)
  return {
    count: have.length,
    avg,
    max: have.length ? Math.max(...have) : null,
    min: have.length ? Math.min(...have) : null,
    met: met ? have.filter(met).length : 0,
    change: avg != null && before ? Math.round(((avg - before) / before) * 100) : null,
  }
}
