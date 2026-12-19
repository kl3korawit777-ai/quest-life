export type Agg = 'sum' | 'last' | 'avg'

export const AGG_LABEL: Record<Agg, string> = { sum: 'รวมทุกสัปดาห์', last: 'ใช้ค่าล่าสุด', avg: 'หาค่าเฉลี่ย' }
export const AGG_SHORT: Record<Agg, string> = { sum: 'รวม', last: 'ล่าสุด', avg: 'เฉลี่ย' }

export interface CvMetric {
  id: string
  label: string
  unit: string
  agg: Agg
}

export interface CvArea {
  id: string
  name: string
  icon_key: string
  color: string
  goal: string
  hidden: boolean
  metrics: CvMetric[]
  sort_order: number
}

export interface CvEntry {
  id: string
  area_id: string
  week_start: string
  title: string
  note: string
  metric_values: Record<string, number>
  tags: string[]
  updated_at: string
}

export const CV_ICONS = [
  { key: 'home', label: 'บ้าน' },
  { key: 'trend', label: 'กราฟ' },
  { key: 'book', label: 'หนังสือ' },
  { key: 'activity', label: 'ชีพจร' },
  { key: 'wallet', label: 'กระเป๋าเงิน' },
  { key: 'briefcase', label: 'กระเป๋างาน' },
  { key: 'users', label: 'ผู้คน' },
  { key: 'target', label: 'เป้า' },
  { key: 'heart', label: 'หัวใจ' },
  { key: 'star', label: 'ดาว' },
  { key: 'code', label: 'โค้ด' },
  { key: 'globe', label: 'โลก' },
  { key: 'music', label: 'ดนตรี' },
  { key: 'camera', label: 'กล้อง' },
  { key: 'cup', label: 'ถ้วย' },
  { key: 'leaf', label: 'ใบไม้' },
] as const

export type CvIconKey = (typeof CV_ICONS)[number]['key']

/** สีสำเร็จรูป 8 สี (ใช้เป็นจุด/แท่ง/พื้นโปร่งเท่านั้น ไม่ใช้เป็นสีตัวอักษร) */
export const CV_COLORS: Record<string, string> = {
  c1: '#338CED',
  c2: '#E76624',
  c3: '#00A888',
  c4: '#D28E05',
  c5: '#E24D8B',
  c6: '#0AAC23',
  c7: '#9887EF',
  c8: '#EB6263',
}

export function areaColor(color: string): string {
  return CV_COLORS[color] ?? (/^#[0-9a-f]{6}$/i.test(color) ? color : CV_COLORS.c1)
}

/** ด้านตั้งต้น 7 ด้านเหมือนไฟล์ต้นฉบับ */
export const STARTER_AREAS: readonly Omit<CvArea, 'id' | 'sort_order' | 'goal' | 'hidden'>[] = [
  { name: 'ชีวิตประจำวัน', icon_key: 'home', color: 'c1', metrics: [{ id: 'mood', label: 'ความพอใจในสัปดาห์', unit: 'เต็ม 10', agg: 'avg' }] },
  { name: 'การลงทุน', icon_key: 'trend', color: 'c2', metrics: [{ id: 'port', label: 'มูลค่าพอร์ต', unit: 'บาท', agg: 'last' }] },
  { name: 'วิชาการ', icon_key: 'book', color: 'c3', metrics: [{ id: 'study-h', label: 'เวลาเรียน', unit: 'ชม.', agg: 'sum' }] },
  { name: 'สุขภาพและการออกกำลังกาย', icon_key: 'activity', color: 'c4', metrics: [{ id: 'move', label: 'ออกกำลังกาย', unit: 'นาที', agg: 'sum' }] },
  {
    name: 'การเงิน',
    icon_key: 'wallet',
    color: 'c5',
    metrics: [
      { id: 'in', label: 'รายรับ', unit: 'บาท', agg: 'sum' },
      { id: 'out', label: 'รายจ่าย', unit: 'บาท', agg: 'sum' },
    ],
  },
  { name: 'งานและอาชีพ', icon_key: 'briefcase', color: 'c6', metrics: [{ id: 'work-h', label: 'เวลาทำงาน', unit: 'ชม.', agg: 'sum' }] },
  { name: 'ความสัมพันธ์และสังคม', icon_key: 'users', color: 'c7', metrics: [] },
]
