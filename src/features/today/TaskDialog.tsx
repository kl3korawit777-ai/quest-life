import { useEffect, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { errorMessage } from '../../lib/api/errors'
import { queryKeys } from '../../lib/api/queries'
import { Button, Dialog, Field, Segmented } from '../../components/ui'
import { useCategories, categoriesKey } from '../settings/CategoriesSection'
import { difficultyCoins, useProfile } from '../settings/useProfile'
import type { Difficulty, TodayTask } from './useToday'

const DIFFS = [
  { value: 'easy', label: 'ง่าย' },
  { value: 'mid', label: 'ปานกลาง' },
  { value: 'hard', label: 'ยาก' },
] as const

interface Props {
  open: boolean
  /** null = งานใหม่ */
  task: TodayTask | null
  /** วันครบกำหนดเริ่มต้นของงานใหม่ (YYYY-MM-DD) */
  defaultDueDate?: string
  onClose: () => void
}

export function TaskDialog({ open, task, defaultDueDate, onClose }: Props) {
  const queryClient = useQueryClient()
  const cats = useCategories()
  const profile = useProfile()
  const presets = difficultyCoins(profile.data?.settings)

  const [title, setTitle] = useState('')
  const [notes, setNotes] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [dueTime, setDueTime] = useState('')
  const [difficulty, setDifficulty] = useState<Difficulty>('mid')
  const [coins, setCoins] = useState('10')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setError(null)
    if (task) {
      setTitle(task.title)
      setNotes(task.notes ?? '')
      setCategoryId(task.category?.id ?? '')
      setDueDate(task.due_date ?? '')
      setDueTime(task.due_time?.slice(0, 5) ?? '')
      setDifficulty(task.difficulty)
      setCoins(String(task.coins))
    } else {
      setTitle('')
      setNotes('')
      setCategoryId('')
      setDueDate(defaultDueDate ?? '')
      setDueTime('')
      setDifficulty('mid')
      setCoins(String(presets.mid))
    }
    // เปิดฟอร์มใหม่เท่านั้นที่ตั้งค่าเริ่มต้น ไม่ reset ตอน presets เปลี่ยน
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, task])

  function pickDifficulty(d: Difficulty) {
    setDifficulty(d)
    setCoins(String(presets[d]))
  }

  const save = useMutation({
    mutationFn: async () => {
      const row = {
        title: title.trim(),
        notes: notes.trim() || null,
        category_id: categoryId || null,
        due_date: dueDate || null,
        due_time: dueDate && dueTime ? dueTime : null,
        difficulty,
        coins: Number(coins),
      }
      const q = task
        ? supabase.from('tasks').update(row).eq('id', task.id)
        : supabase.from('tasks').insert(row)
      const { error: e } = await q
      if (e) throw e
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.today })
      void queryClient.invalidateQueries({ queryKey: queryKeys.monthAll })
      void queryClient.invalidateQueries({ queryKey: categoriesKey })
      onClose()
    },
    onError: (e) => setError(errorMessage((e as { code?: string }).code)),
  })

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const n = Number(coins)
    if (!title.trim()) return setError('ใส่ชื่องานก่อน')
    if (!Number.isInteger(n) || n < 0 || n > 1000) return setError('Coins ต้องเป็นจำนวนเต็ม 0–1000')
    setError(null)
    save.mutate()
  }

  return (
    <Dialog open={open} title={task ? 'แก้ไขงาน' : 'เพิ่มงานแบบละเอียด'} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <Field label="ชื่องาน" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
        <div className="flex flex-col gap-1.5">
          <label htmlFor="task-cat" className="text-sm font-semibold">
            หมวด
          </label>
          <select id="task-cat" className="field" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">ไม่มีหมวด</option>
            {(cats.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex gap-2">
          <div className="flex-1">
            <Field label="วันครบกำหนด" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </div>
          <div className="flex-1">
            <Field label="เวลา" type="time" value={dueTime} disabled={!dueDate} onChange={(e) => setDueTime(e.target.value)} />
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold">ความยาก</span>
          <Segmented options={DIFFS} value={difficulty} onChange={pickDifficulty} aria-label="ความยาก" />
        </div>
        <Field label="Coins ที่ได้" type="number" inputMode="numeric" min={0} max={1000} value={coins} onChange={(e) => setCoins(e.target.value)} />
        <div className="flex flex-col gap-1.5">
          <label htmlFor="task-notes" className="text-sm font-semibold">
            โน้ต
          </label>
          <textarea
            id="task-notes"
            className="field"
            style={{ height: 'auto', minHeight: 72, paddingTop: 10 }}
            maxLength={2000}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>
        {error && (
          <p role="alert" className="m-0 text-[13px] font-semibold text-[var(--danger)]">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            ยกเลิก
          </Button>
          <Button type="submit" loading={save.isPending}>
            {task ? 'บันทึกงาน' : 'เพิ่มงาน'}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
