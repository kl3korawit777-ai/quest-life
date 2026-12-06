import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'

export type RewardType = 'repeat' | 'once' | 'stock'

export interface Reward {
  id: string
  title: string
  icon_key: string
  cost: number
  type: RewardType
  stock_remaining: number | null
}

export const rewardsKey = ['rewards'] as const
export const historyKey = ['coinHistory'] as const
export const HISTORY_PAGE = 7

export function useRewardsList() {
  return useQuery({
    queryKey: rewardsKey,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('rewards')
        .select('id, title, icon_key, cost, type, stock_remaining')
        .is('archived_at', null)
        .order('cost')
        .order('created_at')
      if (error) throw error
      return data as Reward[]
    },
  })
}

export interface HistoryItem {
  id: string
  coins_delta: number
  reason: string
  label: string
  effective_date: string
  created_at: string
}
interface HistoryPage {
  earned_total: number
  spent_total: number
  items: HistoryItem[]
}

/** ประวัติ Coins แบ่งหน้าด้วย p_before = created_at ของรายการสุดท้าย */
export function useCoinHistory() {
  return useInfiniteQuery({
    queryKey: historyKey,
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) => {
      const { data, error } = await supabase.rpc('get_coin_history', {
        p_limit: HISTORY_PAGE,
        ...(pageParam ? { p_before: pageParam } : {}),
      })
      if (error) throw error
      return data as unknown as HistoryPage
    },
    getNextPageParam: (last) => (last.items.length === HISTORY_PAGE ? last.items[HISTORY_PAGE - 1].created_at : undefined),
  })
}
