import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'
import { queryKeys } from '../../lib/api/queries'
import type { AiResult, ChatMessage, Suggestion } from '../../../supabase/functions/ai/logic'
import { applyOrder } from './order'

export type { AiResult, ChatMessage, Suggestion }

export interface AiReport {
  day: string
  summary: string
  mail_summary: string
  quest_order: string[]
  suggestions: Suggestion[]
  created_at: string
}

const reportKey = ['ai', 'report'] as const
const prefsKey = ['ai', 'prefs'] as const

/** เรียกฟังก์ชัน ai; โยนรหัส error สำหรับ errorMessage */
export async function callAi(body: { mode: 'summary' } | { mode: 'chat'; messages: ChatMessage[] }): Promise<AiResult> {
  return invokeAi<AiResult>(body)
}

export async function invokeAi<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('ai', { body })
  if (!error) return data as T
  let code = error instanceof FunctionsFetchError ? 'network' : 'ai_unavailable'
  if (error instanceof FunctionsHttpError) {
    const res = await (error.context as Response).json().catch(() => null)
    code = (res as { error?: string } | null)?.error ?? code
  }
  throw new Error(code)
}

export function useAiReport() {
  return useQuery({
    queryKey: reportKey,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('ai_reports')
        .select('day, summary, mail_summary, quest_order, suggestions, created_at')
        .order('day', { ascending: false })
        .limit(1)
        .maybeSingle()
      if (error) throw error
      return data as AiReport | null
    },
  })
}

export function useSummarize(onError: (code: string) => void) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => callAi({ mode: 'summary' }),
    onError: (e) => onError(e.message),
    onSettled: () => queryClient.invalidateQueries({ queryKey: reportKey }),
  })
}

export function useApplyOrder(onError: (code: string | undefined) => void) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (wanted: string[]) => {
      const { data, error } = await supabase.from('quests').select('id, sort_order').is('archived_at', null).order('sort_order').order('created_at')
      if (error) throw error
      for (const c of applyOrder(data, wanted)) {
        const r = await supabase.from('quests').update({ sort_order: c.sort_order }).eq('id', c.id)
        if (r.error) throw r.error
      }
    },
    onError: (e) => onError((e as { code?: string }).code),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['quests'] })
      return queryClient.invalidateQueries({ queryKey: queryKeys.today })
    },
  })
}

export function useAiPref(key: 'daily' | 'health' | 'mail', onError: (code: string | undefined) => void) {
  const queryClient = useQueryClient()
  const query = useQuery({
    queryKey: [...prefsKey, key],
    queryFn: async () => {
      const { data, error } = await supabase.from('ai_prefs').select('daily, health, mail').maybeSingle()
      if (error) throw error
      return Boolean((data as Record<string, boolean> | null)?.[key])
    },
  })
  const save = useMutation({
    mutationFn: async (value: boolean) => {
      // ไม่มี grant บน user_id จึง upsert ตรง ๆ ไม่ได้: แก้ก่อน ไม่มีแถวค่อยเพิ่ม
      const upd = await supabase.from('ai_prefs').update({ [key]: value } as never).not('daily', 'is', null).select('daily')
      if (upd.error) throw upd.error
      if (upd.data.length === 0) {
        const ins = await supabase.from('ai_prefs').insert({ [key]: value } as never)
        if (ins.error) throw ins.error
      }
    },
    onError: (e) => onError((e as { code?: string }).code),
    onSettled: () => queryClient.invalidateQueries({ queryKey: prefsKey }),
  })
  return { query, save }
}
