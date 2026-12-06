import type { GoalType, Schedule } from '../today/useToday'

export const DAY_SHORT = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'] as const
export const DAY_FULL = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'] as const

/** path ไอคอนชนิดเป้า (จาก Quests.dc.html) */
export const KIND_ICONS: Record<GoalType, string> = {
  check: 'M5 12.5l4.5 4.5L19 7.5',
  count: 'M4 9h16M4 15h16M10 3L8 21M16 3l-2 18',
  minutes: 'M12 7v5l3 2M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18',
}

export const KIND_LABELS: Record<GoalType, string> = { check: 'ติ๊ก', count: 'นับครั้ง', minutes: 'จับเวลา' }

export function scheduleText(s: Schedule): string {
  if (s.kind === 'daily') return 'ทุกวัน'
  if (s.kind === 'times_per_week') return `${s.n} ครั้งต่อสัปดาห์`
  const d = [...s.weekdays].sort((a, b) => a - b)
  if (d.join() === '1,2,3,4,5') return 'จันทร์ถึงศุกร์'
  return d.map((i) => DAY_SHORT[i]).join(' ')
}

export function goalText(type: GoalType, value: number): string {
  if (type === 'check') return 'ติ๊กว่าทำแล้ว'
  return `${value} ${type === 'minutes' ? 'นาที' : 'ครั้ง'}`
}

/** เวลา "HH:mm" ตามเขตเวลาไทย (แสดงผลเท่านั้น ไม่ใช้ตัดสินวัน) */
export function formatTimeBkk(iso: string): string {
  return new Intl.DateTimeFormat('th-TH', {
    timeZone: 'Asia/Bangkok',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(iso))
}
