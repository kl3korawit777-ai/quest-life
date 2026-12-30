import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import type { HealthValues, ImageValues } from '../../../supabase/functions/ai/health'
import { invokeAi } from '../ai/useAi'
import { planTiles } from './logic'

export type HealthLog = { day: string; note: string } & HealthValues

const COLUMNS = 'day, steps, calories, exercise_minutes, sleep_minutes, heart_rate, stress, water, energy, note'
const logsKey = ['health'] as const

/** 60 แถวล่าสุด (พอสำหรับกราฟ 7 วันและแก้ย้อนหลัง) */
export function useHealthLogs() {
  return useQuery({
    queryKey: logsKey,
    queryFn: async () => {
      const { data, error } = await supabase.from('health_logs').select(COLUMNS).order('day', { ascending: false }).limit(60)
      if (error) throw error
      return data as unknown as HealthLog[]
    },
  })
}

export function useSaveHealth() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (row: HealthLog) => {
      const { error } = await supabase.from('health_logs').upsert(row, { onConflict: 'user_id,day' })
      if (error) throw error
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: logsKey }),
  })
}

/** ย่อและตัดภาพในเครื่อง แล้วส่งให้ฟังก์ชัน ai อ่านตัวเลข (ไม่เก็บภาพ) */
export async function readHealthImage(file: File): Promise<ImageValues> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('image_unreadable')
  })
  const plan = planTiles(bitmap.width, bitmap.height)
  const scale = plan.width / bitmap.width
  const images = plan.tiles.map((tile) => {
    const canvas = document.createElement('canvas')
    canvas.width = plan.width
    canvas.height = tile.height
    const g = canvas.getContext('2d')!
    g.fillStyle = '#fff'
    g.fillRect(0, 0, canvas.width, canvas.height)
    g.drawImage(bitmap, 0, tile.y / scale, bitmap.width, tile.height / scale, 0, 0, plan.width, tile.height)
    return canvas.toDataURL('image/jpeg', 0.82).split(',')[1]
  })
  bitmap.close()
  return invokeAi<ImageValues>({ mode: 'image', images })
}
