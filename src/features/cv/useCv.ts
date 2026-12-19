import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import type { CvImport } from './importExport'
import type { CvArea, CvEntry, CvMetric } from './types'

export const cvKeys = { areas: ['cv', 'areas'] as const, entries: ['cv', 'entries'] as const, all: ['cv'] as const }

const AREA_COLS = 'id, name, icon_key, color, goal, hidden, metrics, sort_order'
const ENTRY_COLS = 'id, area_id, week_start, title, note, metric_values, tags, updated_at'

export function useCvAreas() {
  return useQuery({
    queryKey: cvKeys.areas,
    queryFn: async () => {
      const { data, error } = await supabase.from('cv_areas').select(AREA_COLS).order('sort_order').order('created_at')
      if (error) throw error
      return data as unknown as CvArea[]
    },
  })
}

/** ดึงทีละ 1000 แถว (เพดานของ PostgREST) จนครบ */
export function useCvEntries() {
  return useQuery({
    queryKey: cvKeys.entries,
    queryFn: async () => {
      const rows: CvEntry[] = []
      for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase
          .from('cv_entries')
          .select(ENTRY_COLS)
          .order('week_start', { ascending: false })
          .order('id')
          .range(from, from + 999)
        if (error) throw error
        rows.push(...(data as unknown as CvEntry[]))
        if (data.length < 1000) break
      }
      return rows
    },
  })
}

/** รหัสสำหรับ errorMessage: trigger ส่งรหัสใน message, CRUD ตรงส่งรหัส Postgres ใน code */
export function cvErrorCode(e: unknown): string | undefined {
  const err = e as { code?: string; message?: string } | null
  return err?.message === 'cv_full' ? 'cv_full' : err?.code
}

export type AreaInput = Pick<CvArea, 'name' | 'icon_key' | 'color' | 'goal' | 'metrics'>
export type EntryInput = Pick<CvEntry, 'area_id' | 'week_start' | 'title' | 'note' | 'metric_values' | 'tags'>

export function useCvMutations() {
  const queryClient = useQueryClient()
  const onSettled = () => queryClient.invalidateQueries({ queryKey: cvKeys.all })
  const ok = <T,>(r: { error: T | null }) => {
    if (r.error) throw r.error
  }

  const saveArea = useMutation({
    mutationFn: async ({ id, ...v }: AreaInput & { id?: string; sort_order?: number }) =>
      ok(id ? await supabase.from('cv_areas').update(v).eq('id', id) : await supabase.from('cv_areas').insert(v)),
    onSettled,
  })
  const hideArea = useMutation({
    mutationFn: async ({ id, hidden }: { id: string; hidden: boolean }) => ok(await supabase.from('cv_areas').update({ hidden }).eq('id', id)),
    onSettled,
  })
  const moveAreas = useMutation({
    mutationFn: async (changes: { id: string; sort_order: number }[]) => {
      for (const c of changes) ok(await supabase.from('cv_areas').update({ sort_order: c.sort_order }).eq('id', c.id))
    },
    onSettled,
  })
  /** ลบด้าน: ถ้าให้ moveTo = ย้ายบันทึกไปด้านนั้นก่อน ไม่งั้นบันทึกถูกลบตาม (cascade) */
  const deleteArea = useMutation({
    mutationFn: async ({ id, moveTo }: { id: string; moveTo: string | null }) => {
      if (moveTo) ok(await supabase.from('cv_entries').update({ area_id: moveTo }).eq('area_id', id))
      ok(await supabase.from('cv_areas').delete().eq('id', id))
    },
    onSettled,
  })
  const saveEntry = useMutation({
    mutationFn: async ({ id, ...v }: EntryInput & { id?: string }) =>
      ok(id ? await supabase.from('cv_entries').update(v).eq('id', id) : await supabase.from('cv_entries').insert(v)),
    onSettled,
  })
  const deleteEntry = useMutation({
    mutationFn: async (id: string) => ok(await supabase.from('cv_entries').delete().eq('id', id)),
    onSettled,
  })
  /** ด้านชื่อเดียวกัน = ใช้ด้านเดิม (รวมตัวเลขที่ติดตามเพิ่ม); บันทึกที่ซ้ำ (ด้าน+สัปดาห์+หัวข้อ) ข้าม */
  const importData = useMutation({
    mutationFn: async ({ data, mode, areas, entries }: { data: CvImport; mode: 'merge' | 'replace'; areas: CvArea[]; entries: CvEntry[] }) => {
      if (mode === 'replace') ok(await supabase.from('cv_areas').delete().in('id', areas.map((a) => a.id)))
      const keep = mode === 'replace' ? [] : areas
      const idByRef = new Map<string, string>()
      const newAreas: (AreaInput & { id: string; sort_order: number; hidden: boolean })[] = []
      const metricsAdd: { id: string; metrics: CvMetric[] }[] = []
      let order = keep.length ? Math.max(...keep.map((a) => a.sort_order)) + 1 : 0
      for (const a of data.areas) {
        const same = keep.find((k) => k.name === a.name)
        if (same) {
          idByRef.set(a.ref, same.id)
          const extra = a.metrics.filter((m) => !same.metrics.some((x) => x.id === m.id))
          if (extra.length) metricsAdd.push({ id: same.id, metrics: [...same.metrics, ...extra].slice(0, 12) })
        } else {
          const id = crypto.randomUUID()
          idByRef.set(a.ref, id)
          const { ref: _ref, ...rest } = a
          newAreas.push({ ...rest, id, sort_order: order++ })
        }
      }
      if (newAreas.length) ok(await supabase.from('cv_areas').insert(newAreas))
      for (const m of metricsAdd) ok(await supabase.from('cv_areas').update({ metrics: m.metrics }).eq('id', m.id))
      const have = new Set(mode === 'replace' ? [] : entries.map((e) => `${e.area_id}|${e.week_start}|${e.title}`))
      const rows = data.entries
        .map(({ area_ref, ...e }) => ({ ...e, id: crypto.randomUUID(), area_id: idByRef.get(area_ref) as string }))
        .filter((e) => !have.has(`${e.area_id}|${e.week_start}|${e.title}`))
      for (let i = 0; i < rows.length; i += 200) ok(await supabase.from('cv_entries').insert(rows.slice(i, i + 200)))
      return { areas: newAreas.length, entries: rows.length }
    },
    onSettled,
  })
  return { saveArea, hideArea, moveAreas, deleteArea, saveEntry, deleteEntry, importData }
}

export function reorderAreas(list: readonly CvArea[], i: number, dir: -1 | 1): { id: string; sort_order: number }[] {
  const j = i + dir
  if (i < 0 || j < 0 || i >= list.length || j >= list.length) return []
  const next = [...list]
  ;[next[i], next[j]] = [next[j], next[i]]
  return next.flatMap((row, pos) => (row.sort_order === pos ? [] : [{ id: row.id, sort_order: pos }]))
}
