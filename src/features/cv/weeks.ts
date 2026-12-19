/** คำนวณสัปดาห์ ISO (จันทร์–อาทิตย์) จากสตริง YYYY-MM-DD ล้วน ๆ (ไม่แตะเขตเวลาเครื่อง) — "วันนี้" ต้องมาจาก get_today */
const MS_DAY = 86_400_000

export const parse = (s: string): Date => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}
export const iso = (d: Date): string => d.toISOString().slice(0, 10)
export const addDays = (s: string, n: number): string => iso(new Date(parse(s).getTime() + n * MS_DAY))
export const addWeeks = (s: string, n: number): string => addDays(s, n * 7)
export const weekDiff = (a: string, b: string): number => Math.round((parse(b).getTime() - parse(a).getTime()) / (7 * MS_DAY))
export const validDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && iso(parse(s)) === s

/** วันจันทร์ของสัปดาห์ที่มีวันนั้น */
export function getWeekStart(s: string): string {
  return addDays(s, -((parse(s).getUTCDay() + 6) % 7))
}

/** เลขสัปดาห์ ISO ของสัปดาห์ที่เริ่มวันจันทร์ ws */
export function isoWeek(ws: string): { y: number; w: number } {
  const y = Number(addDays(ws, 3).slice(0, 4))
  return { y, w: 1 + weekDiff(getWeekStart(`${y}-01-04`), ws) }
}

const rf = new Intl.DateTimeFormat('th-TH', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const sf = new Intl.DateTimeFormat('th-TH', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const mf = new Intl.DateTimeFormat('th-TH', { month: 'long', year: 'numeric', timeZone: 'UTC' })

/** "15 – 21 ธ.ค. 2569" */
export const rangeText = (ws: string): string => rf.formatRange(parse(ws), parse(addDays(ws, 6)))
export const shortText = (ws: string): string => sf.format(parse(ws))
export const dateText = (s: string): string => rf.format(parse(s))
export const monthText = (ym: string): string => mf.format(parse(`${ym}-01`))

/** เดือน (YYYY-MM) ที่สัปดาห์นี้คาบเกี่ยว: 1 หรือ 2 ค่า */
export const monthsOf = (ws: string): string[] => [...new Set([ws.slice(0, 7), addDays(ws, 6).slice(0, 7)])]
