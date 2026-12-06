import { useEffect, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { callRpc, RpcError } from '../../lib/api/rpc'
import { errorMessage } from '../../lib/api/errors'
import { queryKeys } from '../../lib/api/queries'
import type { TodayTimer } from '../today/useToday'

export interface StopResult {
  quest_id: string
  minutes: number
  log_id: string | null
  completed: boolean
  completion_change: 'awarded' | 'reversed' | 'none'
  coins_delta: number
  balance: number
}

interface Handlers {
  onError: (message: string) => void
  /** ได้ timer_needs_confirm: elapsedMinutes จาก DETAIL */
  onNeedsConfirm?: (elapsedMinutes: number) => void
  onStopped?: (r: StopResult) => void
}

/** start / stop / cancel ของ timer — ทุกตัว invalidate หน้าวันนี้ */
export function useTimerActions({ onError, onNeedsConfirm, onStopped }: Handlers) {
  const queryClient = useQueryClient()
  const settle = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.monthAll })
    return queryClient.invalidateQueries({ queryKey: queryKeys.today })
  }

  const start = useMutation({
    mutationFn: (questId: string) => callRpc('start_timer', { p_quest_id: questId }),
    onError: (e) => onError(e instanceof RpcError ? e.message : errorMessage(undefined)),
    onSettled: settle,
  })

  const stop = useMutation({
    mutationFn: (opts: { confirmLong?: boolean; minutesOverride?: number } = {}) =>
      callRpc<StopResult>('stop_timer', {
        ...(opts.confirmLong ? { p_confirm_long: true } : {}),
        ...(opts.minutesOverride != null ? { p_minutes_override: opts.minutesOverride } : {}),
      }),
    onSuccess: (r) => onStopped?.(r),
    onError: (e) => {
      if (e instanceof RpcError && e.code === 'timer_needs_confirm') {
        onNeedsConfirm?.(Number(e.detail?.elapsed_minutes ?? 0))
        return
      }
      onError(e instanceof RpcError ? e.message : errorMessage(undefined))
    },
    onSettled: settle,
  })

  const cancel = useMutation({
    mutationFn: () => callRpc('cancel_timer', {}),
    onError: (e) => onError(e instanceof RpcError ? e.message : errorMessage(undefined)),
    onSettled: settle,
  })

  return { start, stop, cancel }
}

/**
 * วินาทีที่เดินมาแล้ว: คำนวณจาก started_at ชดเชยนาฬิกาเครื่องด้วย server_now
 * (offset = server_now − เวลาเครื่อง ณ ตอน fetch) tick ทุกวินาทีเฉพาะตอนมี timer
 */
export function useElapsedSeconds(timer: TodayTimer | null, serverNow: string | undefined, fetchedAt: number): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!timer) return
    setNow(Date.now())
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [timer])
  if (!timer || !serverNow) return 0
  const offset = Date.parse(serverNow) - fetchedAt
  return Math.max(0, Math.floor((now + offset - Date.parse(timer.started_at)) / 1000))
}
