import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { queryKeys } from '../../lib/api/queries'

export interface ProfileSettings {
  difficulty_coins: { easy: number; mid: number; hard: number }
  refund_on_untick: boolean
}

export const DEFAULT_DIFFICULTY_COINS = { easy: 5, mid: 10, hard: 20 } as const

export function useProfile() {
  return useQuery({
    queryKey: queryKeys.profile,
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('display_name, settings').single()
      if (error) throw error
      return data as unknown as { display_name: string; settings: ProfileSettings }
    },
  })
}

export function difficultyCoins(settings: ProfileSettings | undefined) {
  return settings?.difficulty_coins ?? DEFAULT_DIFFICULTY_COINS
}
