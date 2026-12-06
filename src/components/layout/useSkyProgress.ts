import { useQuery } from '@tanstack/react-query'
import { queryKeys } from '../../lib/api/queries'
import { DEFAULT_SKY_PROGRESS } from '../../lib/sky'

/**
 * p ล่าสุดของท้องฟ้า (เควสครบ / ทั้งหมดของวันนี้) — หน้าวันนี้เขียนด้วย setQueryData
 * หน้าอื่นอ่านค่าที่ cache ไว้ ไม่มี = 0.25 (ไม่เคย fetch เอง)
 */
export function useSkyProgress(): number {
  const { data } = useQuery({
    queryKey: queryKeys.skyProgress,
    queryFn: () => DEFAULT_SKY_PROGRESS,
    staleTime: Infinity,
    gcTime: Infinity,
    refetchOnWindowFocus: false,
  })
  return data ?? DEFAULT_SKY_PROGRESS
}
