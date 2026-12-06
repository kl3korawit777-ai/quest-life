import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { queryKeys } from '../../lib/api/queries'

export type StatsRange = 'last7' | 'last30' | 'year'

export interface StatsBucket {
  label: string
  date_from: string
  date_to: string
  hours: number
}

/** ผลจาก get_stats (docs/backend.md §5.6) */
export interface StatsData {
  range: StatsRange
  date_from: string
  date_to: string
  buckets: StatsBucket[]
  totals: { hours: number; completions: number; coins_earned: number; perfect_days: number }
  prev_change_pct: number | null
  hours_by_category: { name: string; color: string; hours: number }[]
  heatmap: { date: string; level: 0 | 1 | 2 | 3 | 4 }[]
  top_quests: { name: string; color: string; completions: number; hours: number; coins: number }[]
}

export function useStats(range: StatsRange) {
  return useQuery({
    queryKey: queryKeys.stats(range),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_stats', { p_range: range })
      if (error) throw error
      return data as unknown as StatsData
    },
  })
}

/** ชั่วโมงทศนิยม ≤ 1 ตำแหน่ง ("1.6") */
export function fmtHours(h: number): string {
  return new Intl.NumberFormat('th-TH', { maximumFractionDigits: 1 }).format(Math.round(h * 10) / 10)
}

/** "+12% จากช่วงก่อน" / null → ข้อความไม่มีข้อมูลเทียบ */
export function prevChangeText(pct: number | null, range: StatsRange): string {
  if (pct === null) return 'ยังไม่มีช่วงก่อนให้เทียบ'
  const label = range === 'last7' ? 'จากสัปดาห์ก่อน' : range === 'last30' ? 'จาก 30 วันก่อน' : 'จากปีก่อน'
  return `${pct > 0 ? '+' : ''}${pct}% ${label}`
}
