import { QueryClient } from '@tanstack/react-query'

/** query keys รวมที่เดียว — Phase ถัดไปเติม hooks (useToday, useMonth, ...) ที่นี่ */
export const queryKeys = {
  today: ['today'] as const,
  monthAll: ['month'] as const,
  month: (year: number, month: number) => ['month', year, month] as const,
  stats: (range: string) => ['stats', range] as const,
  profile: ['profile'] as const,
  /** p ของท้องฟ้า (เควสครบ / ทั้งหมดของวันนี้) ที่หน้าวันนี้เขียนไว้ให้หน้าอื่นใช้ */
  skyProgress: ['sky', 'progress'] as const,
}

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { refetchOnWindowFocus: true, retry: 1 },
    },
  })
}
