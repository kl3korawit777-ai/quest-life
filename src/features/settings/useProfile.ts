import { useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { queryKeys } from '../../lib/api/queries'
import { errorMessage } from '../../lib/api/errors'
import { useAuth } from '../auth/AuthProvider'
import type { ThemeChoice } from '../../lib/theme'

export type DayStart = '00:00' | '02:00' | '04:00' | '05:00'

export interface ProfileSettings {
  theme: ThemeChoice
  accent: string
  glass_opacity: number
  difficulty_coins: { easy: number; mid: number; hard: number }
  day_start: DayStart
  refund_on_untick: boolean
}

export interface Profile {
  display_name: string
  settings: ProfileSettings
}

export const DEFAULT_DIFFICULTY_COINS = { easy: 5, mid: 10, hard: 20 } as const

export function useProfile() {
  return useQuery({
    queryKey: queryKeys.profile,
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('display_name, settings').single()
      if (error) throw error
      return data as unknown as Profile
    },
  })
}

export function difficultyCoins(settings: Pick<ProfileSettings, 'difficulty_coins'> | undefined) {
  return settings?.difficulty_coins ?? DEFAULT_DIFFICULTY_COINS
}

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error'

export interface ProfilePatch {
  display_name?: string
  settings?: Partial<ProfileSettings>
}

/**
 * บันทึก profile แบบ debounce 400 ms: รวม patch ที่ค้างอยู่ แล้ว UPDATE settings "ทั้งก้อน"
 * (merge กับค่าล่าสุดใน cache) ไม่ใช่ทีละคีย์ — CHECK ฝั่ง DB ต้องการครบทุกคีย์
 */
export function useProfileSaver(debounceMs = 400) {
  const queryClient = useQueryClient()
  const { session } = useAuth()
  const uid = session?.user.id
  const pending = useRef<ProfilePatch>({})
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [status, setStatus] = useState<SaveStatus>('idle')
  const [error, setError] = useState<string | null>(null)

  async function flush() {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    const patch = pending.current
    pending.current = {}
    if (!uid || (!patch.display_name && !patch.settings)) return
    const cached = queryClient.getQueryData<Profile>(queryKeys.profile)
    if (!cached) return
    const next: Profile = {
      display_name: patch.display_name ?? cached.display_name,
      settings: { ...cached.settings, ...patch.settings },
    }
    setStatus('saving')
    const row: Record<string, unknown> = {}
    if (patch.display_name) row.display_name = next.display_name
    if (patch.settings) row.settings = next.settings
    const { error: e } = await supabase.from('profiles').update(row).eq('user_id', uid)
    if (e) {
      setError(errorMessage((e as { code?: string }).code))
      setStatus('error')
      void queryClient.invalidateQueries({ queryKey: queryKeys.profile })
      return
    }
    setError(null)
    queryClient.setQueryData(queryKeys.profile, next)
    setStatus('saved')
  }

  function save(patch: ProfilePatch, immediate = false) {
    pending.current = {
      display_name: patch.display_name ?? pending.current.display_name,
      settings: { ...pending.current.settings, ...patch.settings },
    }
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => void flush(), immediate ? 0 : debounceMs)
  }

  // ออกจากหน้าก่อนครบ debounce → บันทึกสิ่งที่ค้างทันที
  const flushRef = useRef(flush)
  flushRef.current = flush
  useEffect(() => () => void flushRef.current(), [])

  return { save, status, error }
}
