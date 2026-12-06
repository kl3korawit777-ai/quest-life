import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { errorMessage } from '../../lib/api/errors'
import { queryKeys } from '../../lib/api/queries'
import { Button, Dialog, Glass } from '../../components/ui'

export const CATEGORY_COLORS: readonly { name: string; hex: string }[] = [
  { name: 'ฟ้า', hex: '#3F8FC4' },
  { name: 'เขียวมะกอก', hex: '#6E8B3D' },
  { name: 'ชมพูกุหลาบ', hex: '#C25D78' },
  { name: 'ส้มอิฐ', hex: '#C0663A' },
  { name: 'คราม', hex: '#5B6FD1' },
  { name: 'เทา', hex: '#6B7B84' },
  { name: 'แดง', hex: '#D0504A' },
  { name: 'เหลือง', hex: '#D9A82B' },
  { name: 'เขียว', hex: '#3FA564' },
  { name: 'เขียวน้ำทะเล', hex: '#2E8C86' },
  { name: 'ม่วง', hex: '#8A5CC4' },
  { name: 'น้ำตาล', hex: '#8B6244' },
]

/** หมวดเริ่มต้น (CLAUDE.md ข้อ 5) */
const STARTER: readonly { name: string; color: string }[] = [
  { name: 'ชีววิทยา', color: '#2E8C86' },
  { name: 'ฟิสิกส์', color: '#5B6FD1' },
  { name: 'เคมี', color: '#7A63C4' },
  { name: 'ภาษาอังกฤษ', color: '#C25D78' },
  { name: 'สุขภาพ', color: '#D08A2E' },
]

export interface CategoryRow {
  id: string
  name: string
  color: string
  sort_order: number
}

export const categoriesKey = ['categories'] as const

export function useCategories() {
  return useQuery({
    queryKey: categoriesKey,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('categories')
        .select('id, name, color, sort_order')
        .is('archived_at', null)
        .order('sort_order')
        .order('created_at')
      if (error) throw error
      return data as CategoryRow[]
    },
  })
}

/** จำนวนงานที่ยังไม่เสร็จต่อหมวด */
function useOpenCounts() {
  return useQuery({
    queryKey: ['categories', 'open-counts'],
    queryFn: async () => {
      const { data, error } = await supabase.from('tasks').select('category_id').is('completed_at', null)
      if (error) throw error
      const map = new Map<string, number>()
      for (const r of data) if (r.category_id) map.set(r.category_id, (map.get(r.category_id) ?? 0) + 1)
      return map
    },
  })
}

/** สีของหมวดที่มีอยู่แล้ว: เลือกแล้วบันทึกอัตโนมัติ (debounce 400 ms) */
function RowColor({ cat, onSave }: { cat: CategoryRow; onSave: (id: string, color: string) => void }) {
  const [value, setValue] = useState(cat.color)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => setValue(cat.color), [cat.color])
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])
  return (
    <label className="grid h-11 w-11 flex-none cursor-pointer place-items-center" title="เปลี่ยนสีหมวด">
      <span className="sr-only">เปลี่ยนสีหมวด {cat.name}</span>
      <input
        type="color"
        value={value.toLowerCase()}
        onChange={(e) => {
          const v = e.target.value.toUpperCase()
          setValue(v)
          if (timer.current) clearTimeout(timer.current)
          timer.current = setTimeout(() => onSave(cat.id, v), 400)
        }}
        className="h-7 w-7 cursor-pointer rounded-full border border-[var(--line)] bg-transparent p-0.5"
      />
    </label>
  )
}

function errCode(e: unknown): string | undefined {
  return (e as { code?: string } | null)?.code
}

export function CategoriesSection() {
  const queryClient = useQueryClient()
  const cats = useCategories()
  const counts = useOpenCounts()
  const [name, setName] = useState('')
  const [color, setColor] = useState(CATEGORY_COLORS[0].hex)
  const [error, setError] = useState<string | null>(null)
  const [toHide, setToHide] = useState<CategoryRow | null>(null)

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: categoriesKey })
    void queryClient.invalidateQueries({ queryKey: queryKeys.today })
  }

  const add = useMutation({
    mutationFn: async (rows: { name: string; color: string; sort_order: number }[]) => {
      const { error: e } = await supabase.from('categories').insert(rows)
      if (e) throw e
    },
    onSuccess: () => {
      setName('')
      setError(null)
      refresh()
    },
    onError: (e) => setError(errCode(e) === '23505' ? 'มีหมวดชื่อนี้อยู่แล้ว' : errorMessage(errCode(e))),
  })

  const recolor = useMutation({
    mutationFn: async ({ id, color: c }: { id: string; color: string }) => {
      const { error: e } = await supabase.from('categories').update({ color: c }).eq('id', id)
      if (e) throw e
    },
    onSuccess: refresh,
    onError: (e) => {
      setError(errorMessage(errCode(e)))
      refresh()
    },
  })

  const hide = useMutation({
    mutationFn: async (id: string) => {
      const { error: e } = await supabase.from('categories').update({ archived_at: new Date().toISOString() }).eq('id', id)
      if (e) throw e
    },
    onSuccess: () => {
      setToHide(null)
      refresh()
    },
    onError: (e) => {
      setToHide(null)
      setError(errorMessage(errCode(e)))
    },
  })

  const list = cats.data ?? []
  const nextOrder = list.length ? Math.max(...list.map((c) => c.sort_order)) + 1 : 0

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) {
      setError('ใส่ชื่อหมวดก่อน')
      return
    }
    add.mutate([{ name: trimmed, color, sort_order: nextOrder }])
  }

  return (
    <Glass as="section" aria-labelledby="cat-h" className="flex flex-col gap-3 p-6">
      <h2 id="cat-h" className="m-0 text-xl font-bold">
        หมวดหมู่
      </h2>

      {cats.isSuccess && list.length === 0 && (
        <div className="pane flex flex-col gap-3 p-4">
          <p className="m-0 text-[15px] text-[var(--ink-soft)]">เพิ่มหมวดแรก เช่น ชีววิทยา หรือเพิ่มหมวดตัวอย่างทั้ง 5 หมวดทีเดียว</p>
          <div>
            <Button
              variant="secondary"
              loading={add.isPending}
              onClick={() => add.mutate(STARTER.map((s, i) => ({ ...s, sort_order: i })))}
            >
              เพิ่มหมวดตัวอย่าง 5 หมวด
            </Button>
          </div>
        </div>
      )}

      <ul className="m-0 flex list-none flex-col p-0">
        {list.map((c) => {
          const n = counts.data?.get(c.id) ?? 0
          return (
            <li key={c.id} className="flex min-h-12 items-center gap-3 border-b border-[var(--line-soft)]">
              <RowColor cat={c} onSave={(id, col) => recolor.mutate({ id, color: col })} />
              <span className="flex-1 text-base">{c.name}</span>
              <span className="text-[13px] text-[var(--ink-soft)]">{n ? `${n} งานค้าง` : 'ไม่มีงานค้าง'}</span>
              <button
                type="button"
                className="press grid h-11 w-11 place-items-center rounded-xl border-0 bg-transparent text-[var(--ink-soft)]"
                aria-label={`ซ่อนหมวด ${c.name}`}
                onClick={() => setToHide(c)}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" />
                </svg>
              </button>
            </li>
          )
        })}
      </ul>

      <form onSubmit={submit} className="mt-1 flex flex-wrap items-center gap-2">
        <label htmlFor="cat-new" className="sr-only">
          ชื่อหมวดใหม่
        </label>
        <input
          id="cat-new"
          className="field"
          style={{ flex: '1 1 200px', width: 'auto' }}
          value={name}
          maxLength={30}
          onChange={(e) => setName(e.target.value)}
          placeholder="ชื่อหมวดใหม่ เช่น คณิตศาสตร์"
        />
        <div role="group" aria-label="สีของหมวดใหม่" className="flex flex-wrap items-center gap-1">
          {CATEGORY_COLORS.map((k) => (
            <button
              key={k.hex}
              type="button"
              aria-pressed={color === k.hex}
              aria-label={`สี${k.name}`}
              onClick={() => setColor(k.hex)}
              className="grid h-11 w-8 place-items-center border-0 bg-transparent p-0"
            >
              <span
                className="h-6 w-6 rounded-full"
                style={{ background: k.hex, outline: color === k.hex ? '2px solid var(--ink)' : 'none', outlineOffset: 2 }}
              />
            </button>
          ))}
          <label className="ml-1 grid h-11 w-11 cursor-pointer place-items-center" title="สีกำหนดเอง">
            <span className="sr-only">สีกำหนดเองของหมวดใหม่</span>
            <input
              type="color"
              value={color.toLowerCase()}
              onChange={(e) => setColor(e.target.value.toUpperCase())}
              className="h-8 w-8 cursor-pointer rounded-full border border-[var(--line)] bg-transparent p-0.5"
            />
          </label>
        </div>
        <Button type="submit" loading={add.isPending}>
          เพิ่มหมวด
        </Button>
      </form>
      {error && (
        <p role="alert" className="m-0 text-[13px] font-semibold text-[var(--danger)]">
          {error}
        </p>
      )}

      <Dialog open={toHide !== null} title="ซ่อนหมวดนี้?" onClose={() => setToHide(null)}>
        <p className="mb-4 mt-0 text-[15px] text-[var(--ink-soft)]">
          ซ่อนหมวด “{toHide?.name}” — งานและเควสเดิมยังอยู่ แค่เลือกหมวดนี้ใหม่ไม่ได้
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setToHide(null)}>
            ไม่ซ่อน
          </Button>
          <Button variant="danger" loading={hide.isPending} onClick={() => toHide && hide.mutate(toHide.id)}>
            ซ่อนหมวด
          </Button>
        </div>
      </Dialog>
    </Glass>
  )
}
