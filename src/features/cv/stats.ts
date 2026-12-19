import type { Agg, CvArea, CvEntry, CvMetric } from './types'
import { addWeeks, weekDiff } from './weeks'

/** vals เรียงจากใหม่ไปเก่า */
export function reduceValues(vals: number[], agg: Agg): number | null {
  if (!vals.length) return null
  const s = vals.reduce((a, b) => a + b, 0)
  return agg === 'last' ? vals[0] : agg === 'avg' ? s / vals.length : s
}

/** ลำดับใหม่ → เก่า: สัปดาห์ใหม่กว่าก่อน, สัปดาห์เดียวกันดู updated_at */
export const byNewest = (a: CvEntry, b: CvEntry): number => b.week_start.localeCompare(a.week_start) || b.updated_at.localeCompare(a.updated_at)

export type Span = '12' | '26' | '52' | 'all'

/** รายการสัปดาห์ (จันทร์) เก่า → ใหม่ สิ้นสุดที่ end */
export function spanWeeks(span: Span, end: string, first: string): string[] {
  const n = span === 'all' ? Math.max(1, weekDiff(first, end) + 1) : Number(span)
  return Array.from({ length: n }, (_, i) => addWeeks(end, i - n + 1))
}

export interface MetricSummary {
  m: CvMetric
  total: number | null
  series: (number | null)[]
}

export interface AreaSummary {
  count: number
  weeks: number
  streak: number
  last: CvEntry | undefined
  metrics: MetricSummary[]
}

export function summarizeArea(area: CvArea, entries: CvEntry[], weeks: string[], currentWeek: string): AreaSummary {
  const all = entries.filter((e) => e.area_id === area.id).sort(byNewest)
  const inSpan = all.filter((e) => e.week_start >= weeks[0])
  const have = new Set(all.map((e) => e.week_start))
  let w = currentWeek
  let streak = 0
  if (!have.has(w)) w = addWeeks(w, -1)
  while (have.has(w)) {
    streak++
    w = addWeeks(w, -1)
  }
  return {
    count: inSpan.length,
    weeks: new Set(inSpan.map((e) => e.week_start)).size,
    streak,
    last: all[0],
    metrics: area.metrics.map((m) => {
      const v = inSpan.filter((e) => Number.isFinite(e.metric_values[m.id]))
      const pick = (list: CvEntry[]) =>
        reduceValues(
          list.map((e) => e.metric_values[m.id]),
          m.agg,
        )
      return { m, total: pick(v), series: weeks.map((w2) => pick(v.filter((e) => e.week_start === w2))) }
    }),
  }
}

/** จำนวนบันทึกต่อ (ด้าน|สัปดาห์) */
export function countByAreaWeek(entries: CvEntry[]): Map<string, number> {
  const cnt = new Map<string, number>()
  for (const e of entries) {
    const k = `${e.area_id}|${e.week_start}`
    cnt.set(k, (cnt.get(k) ?? 0) + 1)
  }
  return cnt
}
