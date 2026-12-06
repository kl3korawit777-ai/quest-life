import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { callRpc, RpcError } from '../../lib/api/rpc'
import { errorMessage, isSilentRefetch } from '../../lib/api/errors'
import { queryKeys } from '../../lib/api/queries'

export type Difficulty = 'easy' | 'mid' | 'hard'

export interface TaskCategory {
  id: string
  name: string
  color: string
}

export interface TodayTask {
  id: string
  title: string
  notes: string | null
  category: TaskCategory | null
  due_date: string | null
  due_time: string | null
  difficulty: Difficulty
  coins: number
  completed_at: string | null
  created_at: string
}

/** ผลจาก get_today v1 (docs/backend.md §5.6) — Phase ถัดไปจะเพิ่ม key */
export interface TodayData {
  day: string
  server_now: string
  balance: number
  today_gain: number
  tasks: { open: TodayTask[]; done_today: TodayTask[] }
}

export interface TaskToggleResult {
  task_id: string
  coins_delta: number
  balance: number
}

export function useToday() {
  return useQuery({
    queryKey: queryKeys.today,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_today')
      if (error) throw error
      return data as unknown as TodayData
    },
  })
}

/** ติ๊ก/ยกเลิกติ๊ก: RPC เท่านั้น; already_completed / not_completed → refetch เงียบ ๆ */
export function useToggleTask(onResult: (r: TaskToggleResult) => void, onError: (message: string) => void) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ taskId, done }: { taskId: string; done: boolean }) =>
      callRpc<TaskToggleResult>(done ? 'uncomplete_task' : 'complete_task', { p_task_id: taskId }),
    onSuccess: (r) => onResult(r),
    onError: (e) => {
      const code = e instanceof RpcError ? e.code : undefined
      if (!isSilentRefetch(code)) onError(errorMessage(code))
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.today }),
  })
}
