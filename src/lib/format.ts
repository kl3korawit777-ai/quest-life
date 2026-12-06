const THAI_DAYS = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์']
const THAI_MONTHS = [
  'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
  'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม',
]
const THAI_MONTHS_SHORT = [
  'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.',
  'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.',
]

/** รับ 'YYYY-MM-DD' (วันตามปฏิทิน ไม่แปลงเขตเวลา) */
function parseYmd(ymd: string): { y: number; m: number; d: number; dow: number } {
  const [y, m, d] = ymd.split('-').map(Number)
  if (!y || !m || !d) throw new Error(`invalid date: ${ymd}`)
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  return { y, m, d, dow }
}

/** "อาทิตย์ 6 ธันวาคม" */
export function formatDayLong(ymd: string): string {
  const { m, d, dow } = parseYmd(ymd)
  return `${THAI_DAYS[dow]} ${d} ${THAI_MONTHS[m - 1]}`
}

/** "20 ธ.ค. 2569" (พ.ศ.) */
export function formatDateShort(ymd: string): string {
  const { y, m, d } = parseYmd(ymd)
  return `${d} ${THAI_MONTHS_SHORT[m - 1]} ${y + 543}`
}

/** "ธันวาคม 2569" */
export function formatMonthYear(year: number, month: number): string {
  return `${THAI_MONTHS[month - 1]} ${year + 543}`
}

export function formatNumber(n: number): string {
  return new Intl.NumberFormat('th-TH').format(n)
}

/** นาที → "1 ชม. 30 นาที" / "45 นาที" / "2 ชม." / "0 นาที" */
export function formatMinutes(total: number): string {
  const mins = Math.max(0, Math.round(total))
  const h = Math.floor(mins / 60)
  const m = mins % 60
  if (h === 0) return `${m} นาที`
  if (m === 0) return `${h} ชม.`
  return `${h} ชม. ${m} นาที`
}

/** วินาที → "HH:MM:SS" สำหรับหน้าจับเวลา */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds))
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`
}
