import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { queryKeys } from '../../lib/api/queries'

export interface MonthItem {
  title: string
  color: string
  kind: 'task' | 'quest'
  done: boolean
}

export interface MonthDay {
  date: string
  quests_total: number
  quests_completed: number
  minutes_logged: number
  coins_earned: number
  items: MonthItem[]
}

/** ผลจาก get_month (docs/backend.md §5.6) */
export function useMonth(year: number, month: number) {
  return useQuery({
    queryKey: queryKeys.month(year, month),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_month', { p_year: year, p_month: month })
      if (error) throw error
      return data as unknown as MonthDay[]
    },
  })
}

/** นาที → ชั่วโมงทศนิยม 1 ตำแหน่ง ("1.5") */
export function hoursText(minutes: number): string {
  const h = Math.round((minutes / 60) * 10) / 10
  return String(h)
}
