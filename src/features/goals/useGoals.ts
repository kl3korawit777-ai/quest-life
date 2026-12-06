import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'

export type Horizon = 'short' | 'mid' | 'long'

export interface Goal {
  id: string
  title: string
  horizon: Horizon
  due_date: string | null
  bonus_coins: number
  done_at: string | null
  created_at: string
}

export const goalsKey = ['goals'] as const

export const HORIZONS: Record<Horizon, { title: string; short: string; hint: string; color: string; bonus: number }> = {
  short: { title: 'ระยะสั้น', short: 'สั้น', hint: 'ภายใน 1 เดือน', color: '#52A8A0', bonus: 30 },
  mid: { title: 'ระยะกลาง', short: 'กลาง', hint: '1 ถึง 6 เดือน', color: '#5B6FD1', bonus: 100 },
  long: { title: 'ระยะยาว', short: 'ยาว', hint: 'มากกว่า 6 เดือน', color: '#7A63C4', bonus: 300 },
}
export const HORIZON_KEYS = ['short', 'mid', 'long'] as const

export function useGoals() {
  return useQuery({
    queryKey: goalsKey,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('goals')
        .select('id, title, horizon, due_date, bonus_coins, done_at, created_at')
        .order('created_at')
      if (error) throw error
      return data as unknown as Goal[]
    },
  })
}

/** เรียงวันกำหนดใกล้สุดก่อน ไม่กำหนดวันอยู่ท้าย (เท่ากัน = สร้างก่อนมาก่อน) */
export function byDue(a: Goal, b: Goal): number {
  if (a.due_date && b.due_date) return a.due_date < b.due_date ? -1 : a.due_date > b.due_date ? 1 : a.created_at.localeCompare(b.created_at)
  if (a.due_date) return -1
  if (b.due_date) return 1
  return a.created_at.localeCompare(b.created_at)
}

/** วันที่ตามปฏิทินไทย (Asia/Bangkok) ของ timestamp — ใช้แสดงผลเท่านั้น */
export function bangkokYmd(iso: string): string {
  return new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' })
}
