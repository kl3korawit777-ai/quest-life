import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { callRpc, RpcError } from '../../lib/api/rpc'
import { errorMessage, isSilentRefetch } from '../../lib/api/errors'
import { queryKeys } from '../../lib/api/queries'

export type Difficulty = 'easy' | 'mid' | 'hard'
export type GoalType = 'check' | 'count' | 'minutes'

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

export type Schedule =
  | { kind: 'daily' }
  | { kind: 'days'; weekdays: number[] }
  | { kind: 'times_per_week'; n: number }

export interface QuestLog {
  id: string
  value: number
  source: 'timer' | 'manual'
  created_at: string
}

export interface TodayQuest {
  id: string
  title: string
  category: TaskCategory | null
  goal_type: GoalType
  goal_value: number
  coins: number
  schedule: Schedule
  period_key: string
  /** ยอดของวันนี้ */
  progress: number
  /** วันนี้ถึงเป้าของวันแล้ว (weekly ใช้ดูว่าวันนี้ผ่านหรือยัง) */
  day_done: boolean
  /** รอบนี้ครบแล้ว (daily/days = วันนี้, weekly = สัปดาห์นี้) */
  completed: boolean
  week_days_done: number | null
  week_target: number | null
  today_logs: QuestLog[]
}

export interface TodayTimer {
  quest_id: string
  title: string
  started_at: string
}

/** ผลจาก get_today v2 (docs/backend.md §5.6) */
export interface TodayData {
  day: string
  server_now: string
  balance: number
  today_gain: number
  timer: TodayTimer | null
  nearest_reward: { id: string; title: string; cost: number; icon_key: string } | null
  quests: TodayQuest[]
  tasks: { open: TodayTask[]; done_today: TodayTask[] }
}

export interface TaskToggleResult {
  task_id: string
  coins_delta: number
  balance: number
}

export interface QuestLogResult {
  log_id: string
  period_key: string
  day_total: number
  completed: boolean
  completion_change: 'awarded' | 'reversed' | 'none'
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

function codeOf(e: unknown): string | undefined {
  return e instanceof RpcError ? e.code : undefined
}

/** ติ๊ก/ยกเลิกติ๊กงาน: RPC เท่านั้น; already_completed / not_completed → refetch เงียบ ๆ */
export function useToggleTask(onResult: (r: TaskToggleResult) => void, onError: (message: string) => void) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ taskId, done }: { taskId: string; done: boolean }) =>
      callRpc<TaskToggleResult>(done ? 'uncomplete_task' : 'complete_task', { p_task_id: taskId }),
    onSuccess: (r) => onResult(r),
    onError: (e) => {
      const code = codeOf(e)
      if (!isSilentRefetch(code)) onError(errorMessage(code))
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.monthAll })
      return queryClient.invalidateQueries({ queryKey: queryKeys.today })
    },
  })
}

/** บันทึกเควส (+1/−1/+15 …) */
export function useLogQuest(onResult: (r: QuestLogResult) => void, onError: (message: string) => void) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ questId, value }: { questId: string; value: number }) =>
      callRpc<QuestLogResult>('log_quest', { p_quest_id: questId, p_value: value }),
    onSuccess: (r) => onResult(r),
    onError: (e) => {
      const code = codeOf(e)
      if (!isSilentRefetch(code)) onError(errorMessage(code))
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.monthAll })
      return queryClient.invalidateQueries({ queryKey: queryKeys.today })
    },
  })
}

/** ลบบันทึก (แก้พิมพ์ผิด) */
export function useDeleteQuestLog(onResult: (r: QuestLogResult) => void, onError: (message: string) => void) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ logId }: { logId: string }) => callRpc<QuestLogResult>('delete_quest_log', { p_log_id: logId }),
    onSuccess: (r) => onResult(r),
    onError: (e) => {
      const code = codeOf(e)
      if (code === 'invalid_input') onError('ลบรายการนี้ไม่ได้ ต้องลบรายการที่ตามมาก่อน')
      else if (!isSilentRefetch(code)) onError(errorMessage(code))
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.monthAll })
      return queryClient.invalidateQueries({ queryKey: queryKeys.today })
    },
  })
}
