import { useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { errorMessage } from '../../lib/api/errors'
import { queryKeys } from '../../lib/api/queries'
import { formatDateShort, formatDayLong, formatNumber } from '../../lib/format'
import { Button, CoinFloat, CoinIcon, Dialog, Glass, useToast, type CoinFloatItem } from '../../components/ui'
import { difficultyCoins, useProfile } from '../settings/useProfile'
import { TaskDialog } from './TaskDialog'
import { useToday, useToggleTask, type TodayTask } from './useToday'

const AMBER = '#9A5B12'

/** ymd + 1 วัน (เลขวันที่ล้วน ๆ ไม่ใช้นาฬิกาเครื่อง — "วันนี้" มาจาก get_today.day) */
function nextDay(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10)
}

function dueBadge(due: string | null, day: string): { text: string; color: string } | null {
  if (!due) return null
  if (due < day) return { text: `เลยกำหนด ${formatDateShort(due)}`, color: 'var(--danger)' }
  if (due === day) return { text: 'วันนี้', color: AMBER }
  if (due === nextDay(day)) return { text: 'พรุ่งนี้', color: AMBER }
  return { text: formatDateShort(due), color: 'var(--ink-soft)' }
}

function signed(n: number): string {
  return n < 0 ? `−${formatNumber(Math.abs(n))}` : `+${formatNumber(n)}`
}

export function TodayPage() {
  const queryClient = useQueryClient()
  const toast = useToast()
  const today = useToday()
  const profile = useProfile()
  const [newTitle, setNewTitle] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<TodayTask | null>(null)
  const [deleting, setDeleting] = useState<TodayTask | null>(null)
  const [floats, setFloats] = useState<CoinFloatItem[]>([])
  const [pulse, setPulse] = useState(false)
  const floatId = useRef(0)

  function showDelta(delta: number) {
    if (delta === 0) return
    const id = ++floatId.current
    setFloats((cur) => [...cur, { id, text: signed(delta), gain: delta > 0 }])
    setPulse(true)
    setTimeout(() => setFloats((cur) => cur.filter((f) => f.id !== id)), 1300)
    setTimeout(() => setPulse(false), 250)
  }

  const toggle = useToggleTask(
    (r) => showDelta(r.coins_delta),
    (m) => toast.show(m, 'error'),
  )

  const refresh = () => queryClient.invalidateQueries({ queryKey: queryKeys.today })

  const quickAdd = useMutation({
    mutationFn: async (title: string) => {
      const { error } = await supabase
        .from('tasks')
        .insert({ title, difficulty: 'mid', coins: difficultyCoins(profile.data?.settings).mid })
      if (error) throw error
    },
    onSuccess: () => {
      setNewTitle('')
      void refresh()
    },
    onError: (e) => toast.show(errorMessage((e as { code?: string }).code), 'error'),
  })

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('tasks').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      setDeleting(null)
      void refresh()
    },
    onError: (e) => {
      setDeleting(null)
      toast.show(errorMessage((e as { code?: string }).code), 'error')
    },
  })

  function submitQuick(e: React.FormEvent) {
    e.preventDefault()
    const t = newTitle.trim()
    if (t) quickAdd.mutate(t)
  }

  function openNew() {
    setEditing(null)
    setFormOpen(true)
  }

  const data = today.data
  const pendingId = toggle.isPending ? toggle.variables?.taskId : undefined

  function row(t: TodayTask, done: boolean) {
    const due = data && !done ? dueBadge(t.due_date, data.day) : null
    return (
      <li key={t.id} className="flex min-h-12 items-center gap-1 rounded-[14px] px-1.5 py-0.5">
        <button
          type="button"
          className="press grid h-11 w-11 flex-none place-items-center rounded-xl border-0 bg-transparent"
          aria-pressed={done}
          aria-label={done ? `ยกเลิกการทำ ${t.title}` : `ทำ ${t.title} เสร็จ`}
          disabled={pendingId === t.id}
          onClick={() => toggle.mutate({ taskId: t.id, done })}
        >
          <span
            className="grid h-6 w-6 place-items-center rounded-lg"
            style={{
              border: `2px solid ${done ? 'var(--accent)' : 'rgba(19,48,58,0.35)'}`,
              background: done ? 'var(--accent)' : 'transparent',
              transition: 'background .2s ease',
            }}
          >
            {done && (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 12.5l4.5 4.5L19 7.5" />
              </svg>
            )}
          </span>
        </button>
        <span className="flex min-w-0 flex-1 items-center gap-2 text-base" style={{ textDecoration: done ? 'line-through' : 'none', opacity: done ? 0.55 : 1 }}>
          {t.category && <span aria-hidden="true" className="h-2 w-2 flex-none rounded-full" style={{ background: t.category.color }} />}
          <span className="min-w-0 break-words">{t.title}</span>
          {t.category && <span className="sr-only">หมวด {t.category.name}</span>}
        </span>
        {due && (
          <span className="whitespace-nowrap text-[13px] font-semibold" style={{ color: due.color }}>
            {due.text}
          </span>
        )}
        <span className="inline-flex items-center gap-1 whitespace-nowrap text-[13px] font-semibold">
          <CoinIcon size={13} />
          <span className="num">{formatNumber(t.coins)}</span>
        </span>
        <button
          type="button"
          className="press grid h-11 w-11 flex-none place-items-center rounded-xl border-0 bg-transparent text-[var(--ink-soft)]"
          aria-label={`แก้ไข ${t.title}`}
          onClick={() => {
            setEditing(t)
            setFormOpen(true)
          }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4" />
          </svg>
        </button>
        <button
          type="button"
          className="press grid h-11 w-11 flex-none place-items-center rounded-xl border-0 bg-transparent text-[var(--ink-soft)]"
          aria-label={`ลบ ${t.title}`}
          onClick={() => setDeleting(t)}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" />
          </svg>
        </button>
      </li>
    )
  }

  const balance = data?.balance ?? 0

  return (
    <>
      <header className="px-1.5 pt-2">
        <h1 className="m-0 text-[40px] font-bold leading-[1.15] tracking-tight">วันนี้</h1>
        <p className="m-0 text-base text-[var(--ink-soft)]">{data ? formatDayLong(data.day) : ' '}</p>
      </header>

      {today.isError && (
        <Glass as="section" className="flex flex-wrap items-center gap-3 p-5">
          <p role="alert" className="m-0 flex-1 text-[15px] font-semibold text-[var(--danger)]">
            โหลดข้อมูลวันนี้ไม่สำเร็จ
          </p>
          <Button variant="secondary" onClick={() => void today.refetch()}>
            ลองใหม่
          </Button>
        </Glass>
      )}

      <div className="flex flex-wrap items-start gap-5">
        <div className="flex min-w-0 flex-[2_1_420px] flex-col gap-5">
          <Glass as="section" aria-labelledby="t-h" className="flex flex-col gap-2.5 p-[22px]">
            <div className="flex items-baseline justify-between gap-3 px-1">
              <h2 id="t-h" className="m-0 text-xl font-bold">
                งานที่ต้องทำ
              </h2>
              <span className="text-sm text-[var(--ink-soft)]">เหลือ {data?.tasks.open.length ?? 0} งาน</span>
            </div>
            <form onSubmit={submitQuick} className="mb-1 flex flex-wrap gap-2">
              <label htmlFor="new-task" className="sr-only">
                ชื่องานใหม่
              </label>
              <input
                id="new-task"
                className="field"
                style={{ flex: '1 1 160px', width: 'auto', height: 46 }}
                value={newTitle}
                maxLength={120}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="พิมพ์งานใหม่ แล้วกดเพิ่ม"
              />
              <Button type="submit" loading={quickAdd.isPending}>
                เพิ่มงาน
              </Button>
              <Button variant="secondary" onClick={openNew}>
                เพิ่มแบบละเอียด
              </Button>
            </form>

            {today.isPending && <p role="status" className="m-0 px-1 text-[15px] text-[var(--ink-soft)]">กำลังโหลด…</p>}
            {data && data.tasks.open.length === 0 && data.tasks.done_today.length === 0 && (
              <p className="m-0 px-1 text-[15px] text-[var(--ink-soft)]">ยังไม่มีงาน พิมพ์งานแรกด้านบนได้เลย</p>
            )}
            <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
              {data?.tasks.open.map((t) => row(t, false))}
            </ul>
            {data && data.tasks.done_today.length > 0 && (
              <>
                <h3 className="m-0 mt-2 px-1 text-sm font-semibold text-[var(--ink-soft)]">ทำเสร็จวันนี้</h3>
                <ul className="m-0 flex list-none flex-col gap-0.5 p-0">{data.tasks.done_today.map((t) => row(t, true))}</ul>
              </>
            )}
          </Glass>
        </div>

        <aside className="flex min-w-0 flex-[1_1_300px] flex-col gap-5">
          <Glass as="section" aria-label="กระเป๋า Coins" className="relative flex flex-col gap-1.5 p-6">
            <span className="text-[15px] text-[var(--ink-soft)]">Coins ของคุณ</span>
            <div className="flex items-center gap-3">
              <svg width="44" height="44" viewBox="0 0 44 44" aria-hidden="true">
                <circle cx="22" cy="22" r="20" fill="var(--coin)" />
                <circle cx="22" cy="22" r="13.5" fill="none" stroke="var(--coin-deep)" strokeWidth="2.5" />
                <circle cx="22" cy="22" r="20" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="2" />
              </svg>
              <span
                className="num text-[64px] font-bold leading-none tracking-[-2px]"
                aria-live="polite"
                style={{
                  color: balance < 0 ? 'var(--danger)' : undefined,
                  transform: `scale(${pulse ? 1.06 : 1})`,
                  transformOrigin: 'left center',
                  transition: 'transform .25s ease',
                }}
              >
                {balance < 0 ? `−${formatNumber(Math.abs(balance))}` : formatNumber(balance)}
              </span>
            </div>
            <span className="text-sm text-[var(--ink-soft)]">
              วันนี้ได้มา <span className="num font-bold text-[var(--ink)]">{signed(data?.today_gain ?? 0)}</span>
            </span>
            <CoinFloat items={floats} />
          </Glass>
        </aside>
      </div>

      <TaskDialog open={formOpen} task={editing} onClose={() => setFormOpen(false)} />

      <Dialog open={deleting !== null} title="ลบงานนี้?" onClose={() => setDeleting(null)}>
        <p className="mb-4 mt-0 text-[15px] text-[var(--ink-soft)]">
          ลบ “{deleting?.title}”
          {deleting?.completed_at ? ' — Coins ที่ได้ไปแล้วยังอยู่' : ''}
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setDeleting(null)}>
            ไม่ลบ
          </Button>
          <Button variant="danger" loading={remove.isPending} onClick={() => deleting && remove.mutate(deleting.id)}>
            ลบงาน
          </Button>
        </div>
      </Dialog>
    </>
  )
}
