import type { CvArea, CvEntry, CvMetric } from './types'
import { CV_ICONS } from './types'
import { getWeekStart, validDate, isoWeek } from './weeks'

/** ข้อมูลที่อ่านเข้ามา (ไฟล์ส่งออกของหน้านี้ หรือไฟล์ cv-timeline.json รุ่นเดิม) หลังตรวจและปรับแล้ว */
export interface CvImport {
  areas: (Omit<CvArea, 'id'> & { ref: string })[]
  entries: { area_ref: string; week_start: string; title: string; note: string; metric_values: Record<string, number>; tags: string[] }[]
}

const str = (v: unknown, n: number): string => (typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, n) : '')
const OLD_ICONS: Record<string, string> = { '🏠': 'home', '📈': 'trend', '📚': 'book', '🏃': 'activity', '💰': 'wallet', '💼': 'briefcase', '👥': 'users' }
const ICON_KEYS = new Set<string>(CV_ICONS.map((i) => i.key))
const AGGS = new Set(['sum', 'last', 'avg'])
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

export function parseImport(raw: unknown): CvImport {
  if (!isObj(raw) || !Array.isArray(raw.areas) || !Array.isArray(raw.entries)) throw new Error('ไฟล์นี้ไม่ใช่ข้อมูลที่ส่งออกจากหน้านี้')
  if (typeof raw.schemaVersion === 'number' && raw.schemaVersion > 1) throw new Error('ไฟล์นี้มาจากเวอร์ชันที่ใหม่กว่า')
  const seen = new Set<string>()
  const areas: CvImport['areas'] = []
  for (const a of raw.areas.slice(0, 20)) {
    if (!isObj(a)) continue
    const ref = str(a.id, 80) || `a${areas.length}`
    if (seen.has(ref)) continue
    seen.add(ref)
    const icon = OLD_ICONS[str(a.icon, 16)] ?? str(a.icon_key ?? a.icon, 16)
    const metrics: CvMetric[] = (Array.isArray(a.metrics) ? a.metrics : [])
      .filter((m): m is Record<string, unknown> => isObj(m) && !!m.id && !!m.label)
      .slice(0, 12)
      .map((m) => ({ id: str(m.id, 80), label: str(m.label, 80), unit: str(m.unit, 30), agg: (AGGS.has(String(m.agg)) ? m.agg : 'sum') as CvMetric['agg'] }))
    areas.push({
      ref,
      name: str(a.name, 80).trim() || 'ไม่มีชื่อ',
      icon_key: ICON_KEYS.has(icon) ? icon : 'target',
      color: /^(c[1-8]|#[0-9a-f]{6})$/i.test(String(a.color)) ? String(a.color) : 'c1',
      goal: str(a.goal, 300),
      hidden: !!a.hidden,
      metrics,
      sort_order: areas.length,
    })
  }
  const entries: CvImport['entries'] = []
  for (const e of raw.entries.slice(0, 5000)) {
    if (!isObj(e) || !seen.has(String(e.areaId ?? e.area_id)) || !validDate(e.weekStart ?? e.week_start)) continue
    const values = isObj(e.values ?? e.metric_values) ? (e.values ?? e.metric_values) : {}
    entries.push({
      area_ref: String(e.areaId ?? e.area_id),
      week_start: getWeekStart(String(e.weekStart ?? e.week_start)),
      title: str(e.title, 200).trim() || 'ไม่มีหัวข้อ',
      note: str(e.note, 20000),
      metric_values: Object.fromEntries(Object.entries(values as Record<string, unknown>).filter(([, v]) => typeof v === 'number' && Number.isFinite(v))) as Record<string, number>,
      tags: (Array.isArray(e.tags) ? e.tags : []).map((t) => str(t, 40)).filter(Boolean).slice(0, 20),
    })
  }
  return { areas, entries }
}

export function buildExport(areas: CvArea[], entries: CvEntry[], now = new Date()): string {
  const data = {
    schemaVersion: 1,
    exportedAt: now.toISOString(),
    areas: areas.map((a) => ({ id: a.id, name: a.name, icon_key: a.icon_key, color: a.color, goal: a.goal, hidden: a.hidden, metrics: a.metrics })),
    entries: entries.map((e) => ({
      id: e.id,
      areaId: e.area_id,
      weekStart: e.week_start,
      week: `${isoWeek(e.week_start).y}-W${String(isoWeek(e.week_start).w).padStart(2, '0')}`,
      title: e.title,
      note: e.note,
      values: e.metric_values,
      tags: e.tags,
    })),
  }
  return JSON.stringify(data, null, 2)
}

