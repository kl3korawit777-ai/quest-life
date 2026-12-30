import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useLocation, useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import type { Suggestion } from '../ai/useAi'
import { errorMessage } from '../../lib/api/errors'
import { queryKeys } from '../../lib/api/queries'
import { Button, CoinIcon, Dialog, Glass, Switch, Skeleton, QueryError } from '../../components/ui'
import { useCategories } from '../settings/CategoriesSection'
import { difficultyCoins, useProfile } from '../settings/useProfile'
import type { GoalType, Schedule } from '../today/useToday'
import { DAY_FULL, DAY_SHORT, KIND_ICONS, KIND_LABELS, goalText, scheduleText } from './questLabels'

interface QuestRow {
  id: string
  title: string
  category_id: string | null
  goal_type: GoalType
  goal_value: number
  schedule: Schedule
  coins: number
  active: boolean
  sort_order: number
}

type Filter = 'all' | 'daily' | 'days' | 'times_per_week' | 'off'
const FILTERS: readonly { value: Filter; label: string }[] = [
  { value: 'all', label: 'ทั้งหมด' },
  { value: 'daily', label: 'ทุกวัน' },
  { value: 'days', label: 'เลือกวัน' },
  { value: 'times_per_week', label: 'ต่อสัปดาห์' },
  { value: 'off', label: 'ปิดไว้' },
]
const KINDS: readonly GoalType[] = ['check', 'count', 'minutes']
const SCHEDULE_KINDS: readonly { value: Schedule['kind']; label: string }[] = [
  { value: 'daily', label: 'ทุกวัน' },
  { value: 'days', label: 'เลือกวัน' },
  { value: 'times_per_week', label: 'ต่อสัปดาห์' },
]

interface Draft {
  title: string
  categoryId: string
  goalType: GoalType
  goalValue: string
  kind: Schedule['kind']
  weekdays: number[]
  n: string
  coins: string
}

const questsKey = ['quests'] as const

function emptyDraft(mid: number): Draft {
  return { title: '', categoryId: '', goalType: 'check', goalValue: '1', kind: 'daily', weekdays: [], n: '3', coins: String(mid) }
}

function toDraft(q: QuestRow): Draft {
  return {
    title: q.title,
    categoryId: q.category_id ?? '',
    goalType: q.goal_type,
    goalValue: String(q.goal_value),
    kind: q.schedule.kind,
    weekdays: q.schedule.kind === 'days' ? [...q.schedule.weekdays] : [],
    n: q.schedule.kind === 'times_per_week' ? String(q.schedule.n) : '3',
    coins: String(q.coins),
  }
}

function buildSchedule(d: Draft): Schedule {
  if (d.kind === 'daily') return { kind: 'daily' }
  if (d.kind === 'days') return { kind: 'days', weekdays: [...d.weekdays].sort((a, b) => a - b) }
  return { kind: 'times_per_week', n: Number(d.n) }
}

/** error จาก supabase-js (CRUD ตรง): trigger/RPC ใช้ P0001 + message เป็นรหัส */
function codeOf(e: unknown): string | undefined {
  const x = e as { code?: string; message?: string } | null
  return x?.code === 'P0001' ? x.message : x?.code
}

export function QuestsPage() {
  const queryClient = useQueryClient()
  const cats = useCategories()
  const profile = useProfile()
  const presets = difficultyCoins(profile.data?.settings)

  const list = useQuery({
    queryKey: questsKey,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('quests')
        .select('id, title, category_id, goal_type, goal_value, schedule, coins, active, sort_order')
        .is('archived_at', null)
        .order('sort_order')
        .order('created_at')
      if (error) throw error
      return data as unknown as QuestRow[]
    },
  })
  const quests = useMemo(() => list.data ?? [], [list.data])

  const [filter, setFilter] = useState<Filter>('all')
  const [selId, setSelId] = useState<string | null>(null)
  const [draft, setDraft] = useState<Draft>(() => emptyDraft(presets.mid))
  const [msg, setMsg] = useState<{ text: string; error: boolean } | null>(null)
  const [confirmHide, setConfirmHide] = useState(false)

  // ข้อเสนอจากผู้ช่วย: เติมฟอร์มให้ตรวจ ไม่บันทึกเอง
  const location = useLocation()
  const navigate = useNavigate()
  const suggestion = (location.state as { suggestion?: Suggestion } | null)?.suggestion
  useEffect(() => {
    if (!suggestion || !list.isSuccess || !profile.isSuccess) return
    const s = suggestion
    const target = quests.find((q) => q.id === s.quest_id)
    if (s.action === 'add') {
      setSelId(null)
      setDraft({ ...emptyDraft(presets.mid), title: s.title, goalType: s.goal_type, goalValue: String(s.goal_value), coins: String(s.coins) })
      setMsg({ text: 'ข้อเสนอจากผู้ช่วย ตรวจแล้วกด “สร้างเควส”', error: false })
    } else if (target) {
      setSelId(target.id)
      if (s.action === 'adjust') {
        setDraft({ ...toDraft(target), goalValue: target.goal_type === 'check' ? '1' : String(s.goal_value), coins: String(s.coins) })
        setMsg({ text: 'ข้อเสนอจากผู้ช่วย ตรวจแล้วกด “บันทึกการแก้ไข”', error: false })
      } else {
        setDraft(toDraft(target))
        setMsg({ text: 'ผู้ช่วยเสนอให้ปิดเควสนี้ ปิดได้ด้วยสวิตช์ในรายการ', error: false })
      }
    }
    navigate(location.pathname, { replace: true, state: null })
  }, [suggestion, list.isSuccess, profile.isSuccess]) // eslint-disable-line react-hooks/exhaustive-deps

  const selected = quests.find((q) => q.id === selId) ?? null
  const isNew = selected === null

  // เควสที่เลือกถูกซ่อน/หายไป → กลับเป็นฟอร์มใหม่
  useEffect(() => {
    if (selId && list.isSuccess && !quests.some((q) => q.id === selId)) {
      setSelId(null)
      setDraft(emptyDraft(presets.mid))
    }
  }, [selId, list.isSuccess, quests, presets.mid])

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: questsKey })
    void queryClient.invalidateQueries({ queryKey: queryKeys.today })
  }

  const save = useMutation({
    mutationFn: async () => {
      const row = {
        title: draft.title.trim(),
        category_id: draft.categoryId || null,
        goal_value: draft.goalType === 'check' ? 1 : Number(draft.goalValue),
        schedule: buildSchedule(draft),
        coins: Number(draft.coins),
      }
      if (selected) {
        const { error } = await supabase.from('quests').update(row).eq('id', selected.id)
        if (error) throw error
        return null
      }
      const nextOrder = quests.length ? Math.max(...quests.map((q) => q.sort_order)) + 1 : 0
      const { data, error } = await supabase
        .from('quests')
        .insert({ ...row, goal_type: draft.goalType, sort_order: nextOrder })
        .select('id')
        .single()
      if (error) throw error
      return data.id as string
    },
    onSuccess: (newId) => {
      setMsg({ text: selected ? 'บันทึกการแก้ไขแล้ว' : 'สร้างเควสแล้ว', error: false })
      if (newId) setSelId(newId)
      refresh()
    },
    onError: (e) => setMsg({ text: errorMessage(codeOf(e)), error: true }),
  })

  const toggleActive = useMutation({
    mutationFn: async ({ id, active }: { id: string; active: boolean }) => {
      const { error } = await supabase.from('quests').update({ active }).eq('id', id)
      if (error) throw error
    },
    onSuccess: refresh,
    onError: (e) => setMsg({ text: errorMessage(codeOf(e)), error: true }),
  })

  const hide = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('quests').update({ archived_at: new Date().toISOString() }).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      setConfirmHide(false)
      setSelId(null)
      setDraft(emptyDraft(presets.mid))
      setMsg({ text: 'ซ่อนเควสแล้ว', error: false })
      refresh()
    },
    onError: (e) => {
      setConfirmHide(false)
      setMsg({ text: errorMessage(codeOf(e)), error: true })
    },
  })

  const shown = quests.filter((q) =>
    filter === 'all' ? true : filter === 'off' ? !q.active : q.active && q.schedule.kind === filter,
  )
  const activeCount = quests.filter((q) => q.active).length
  const catById = new Map((cats.data ?? []).map((c) => [c.id, c]))
  const patch = (p: Partial<Draft>) => {
    setDraft((d) => ({ ...d, ...p }))
    setMsg(null)
  }

  function pick(q: QuestRow) {
    setSelId(q.id)
    setDraft(toDraft(q))
    setMsg(null)
  }
  function startNew() {
    setSelId(null)
    setDraft(emptyDraft(presets.mid))
    setMsg(null)
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const goal = Number(draft.goalValue)
    const coins = Number(draft.coins)
    if (!draft.title.trim()) return setMsg({ text: 'ตั้งชื่อเควสก่อนบันทึก', error: true })
    if (draft.goalType !== 'check' && (!Number.isInteger(goal) || goal < 1 || goal > 100000))
      return setMsg({ text: 'เป้าต่อรอบต้องเป็นจำนวนเต็ม 1–100,000', error: true })
    if (draft.kind === 'days' && draft.weekdays.length === 0) return setMsg({ text: 'เลือกอย่างน้อยหนึ่งวัน', error: true })
    const n = Number(draft.n)
    if (draft.kind === 'times_per_week' && (!Number.isInteger(n) || n < 1 || n > 7))
      return setMsg({ text: 'จำนวนครั้งต่อสัปดาห์ต้องเป็น 1–7', error: true })
    if (!Number.isInteger(coins) || coins < 0 || coins > 1000) return setMsg({ text: 'Coins ต้องเป็นจำนวนเต็ม 0–1,000', error: true })
    setMsg(null)
    save.mutate()
  }

  // เตือนเมื่อแก้เป้า/วัน/จำนวนครั้งของเควสเดิม
  const changedRule =
    selected !== null &&
    (String(selected.goal_value) !== draft.goalValue ||
      JSON.stringify(selected.schedule) !== JSON.stringify(buildSchedule(draft)))

  const previewColor = catById.get(draft.categoryId)?.color ?? 'var(--ink-soft)'
  const previewGoal = draft.goalType === 'check' ? 1 : Number(draft.goalValue) || 1
  const previewLine = `${scheduleText(buildSchedule(draft))}, เป้า ${goalText(draft.goalType, previewGoal)}`

  return (
    <div className="flex min-w-0 flex-wrap items-start gap-5">
      <Glass as="section" aria-labelledby="ql-h" className="box-border flex min-w-0 flex-[999_1_440px] flex-col gap-3.5 p-[22px]">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex-[1_1_200px]">
            <h1 id="ql-h" className="m-0 text-[32px] font-bold tracking-tight">
              เควสทั้งหมด
            </h1>
            <p className="m-0 mt-0.5 text-sm text-[var(--ink-soft)]">เปิดอยู่ {activeCount} เควส จะขึ้นในหน้าวันนี้ตามรอบที่ตั้งไว้</p>
          </div>
          <Button onClick={startNew}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
            สร้างเควสใหม่
          </Button>
        </div>
        <div role="group" aria-label="กรองเควส" className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              aria-pressed={filter === f.value}
              onClick={() => setFilter(f.value)}
              className="press h-[44px] rounded-full px-3.5 text-sm font-semibold text-[var(--ink)]"
              style={{
                border: `1px solid ${filter === f.value ? 'var(--accent)' : 'var(--line)'}`,
                background: filter === f.value ? 'var(--surface-strong)' : 'var(--surface-soft)',
              }}
            >
              {f.label}
            </button>
          ))}
        </div>

        {list.isPending && <Skeleton rows={4} />}
        {list.isError && <QueryError message="โหลดเควสไม่สำเร็จ" onRetry={() => void list.refetch()} />}
        {list.isSuccess && quests.length === 0 && (
          <p className="m-0 text-[15px] text-[var(--ink-soft)]">ยังไม่มีเควส สร้างเควสแรกได้จากฟอร์มด้านขวา</p>
        )}
        {shown.map((q) => {
          const cat = q.category_id ? catById.get(q.category_id) : undefined
          const color = cat?.color ?? 'var(--ink-soft)'
          return (
            <div
              key={q.id}
              className="pane flex items-center gap-3.5 px-4 py-3.5"
              style={{ borderRadius: 18, outline: q.id === selId ? '2px solid var(--accent)' : 'none', opacity: q.active ? 1 : 0.6 }}
            >
              <button
                type="button"
                onClick={() => pick(q)}
                aria-label={`แก้ไขเควส ${q.title}`}
                className="flex min-h-11 min-w-0 flex-1 items-center gap-3.5 border-0 bg-transparent p-0 text-left text-[var(--ink)]"
              >
                <span aria-hidden="true" className="grid h-10 w-10 flex-none place-items-center rounded-xl" style={{ background: `${color}22` }}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d={KIND_ICONS[q.goal_type]} />
                  </svg>
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-base font-semibold">{q.title}</span>
                  <span className="text-[13px] text-[var(--ink-soft)]">
                    {cat?.name ?? 'ไม่มีหมวด'}, {scheduleText(q.schedule)}, เป้า {goalText(q.goal_type, q.goal_value)}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1 whitespace-nowrap text-sm font-bold">
                  <CoinIcon size={14} />
                  <span className="num">{q.coins}</span>
                </span>
              </button>
              <Switch
                checked={q.active}
                aria-label={`${q.active ? 'ปิด' : 'เปิด'}เควส ${q.title}`}
                disabled={toggleActive.isPending}
                onChange={(active) => toggleActive.mutate({ id: q.id, active })}
              />
            </div>
          )
        })}
      </Glass>

      <Glass as="aside" aria-labelledby="ed-h" className="box-border flex min-w-0 flex-[1_1_360px] flex-col p-6">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <h2 id="ed-h" className="m-0 text-[22px] font-bold">
            {isNew ? 'เควสใหม่' : 'แก้ไขเควส'}
          </h2>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="q-name" className="text-sm font-semibold">
              ชื่อเควส
            </label>
            <input id="q-name" className="field" value={draft.title} maxLength={80} onChange={(e) => patch({ title: e.target.value })} placeholder="เช่น อ่านชีวะ บทระบบประสาท" />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="q-cat" className="text-sm font-semibold">
              หมวด
            </label>
            <select id="q-cat" className="field" value={draft.categoryId} onChange={(e) => patch({ categoryId: e.target.value })}>
              <option value="">ไม่มีหมวด</option>
              {(cats.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
            <legend className="mb-1.5 text-sm font-semibold">นับความสำเร็จแบบ</legend>
            <div className="grid grid-cols-3 gap-1.5">
              {KINDS.map((k) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={draft.goalType === k}
                  disabled={!isNew}
                  onClick={() => patch({ goalType: k, goalValue: k === 'check' ? '1' : draft.goalType === 'check' ? '1' : draft.goalValue })}
                  className="press flex min-h-16 flex-col items-center justify-center gap-1 rounded-[14px] p-2 text-sm font-semibold text-[var(--ink)] disabled:opacity-60"
                  style={{
                    border: draft.goalType === k ? '2px solid var(--accent)' : '1px solid var(--surface-soft)',
                    background: draft.goalType === k ? 'var(--surface-strong)' : 'var(--surface-soft)',
                  }}
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d={KIND_ICONS[k]} />
                  </svg>
                  {KIND_LABELS[k]}
                </button>
              ))}
            </div>
            {draft.goalType !== 'check' && (
              <div className="flex items-center gap-2.5">
                <label htmlFor="q-goal" className="whitespace-nowrap text-sm">
                  เป้าต่อรอบ
                </label>
                <input id="q-goal" className="field num" style={{ width: 110 }} type="number" min={1} value={draft.goalValue} onChange={(e) => patch({ goalValue: e.target.value })} />
                <span className="text-[15px]">{draft.goalType === 'minutes' ? 'นาที' : 'ครั้ง'}</span>
              </div>
            )}
          </fieldset>

          <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
            <legend className="mb-1.5 text-sm font-semibold">ทำซ้ำ</legend>
            <div role="group" aria-label="ชนิดการทำซ้ำ" className="flex gap-1 rounded-2xl bg-[var(--track)] p-1">
              {SCHEDULE_KINDS.map((m) => (
                <button
                  key={m.value}
                  type="button"
                  aria-pressed={draft.kind === m.value}
                  disabled={!isNew}
                  onClick={() => patch({ kind: m.value })}
                  className="press h-11 flex-1 rounded-xl border-0 text-sm font-semibold disabled:opacity-60"
                  style={{ color: draft.kind === m.value ? 'var(--ink)' : 'var(--ink-soft)', background: draft.kind === m.value ? 'var(--surface-strong)' : 'transparent' }}
                >
                  {m.label}
                </button>
              ))}
            </div>
            {draft.kind === 'days' && (
              <div role="group" aria-label="เลือกวัน" className="grid grid-cols-7 gap-1.5">
                {DAY_SHORT.map((label, i) => {
                  const on = draft.weekdays.includes(i)
                  return (
                    <button
                      key={label}
                      type="button"
                      aria-pressed={on}
                      aria-label={DAY_FULL[i]}
                      onClick={() => patch({ weekdays: on ? draft.weekdays.filter((x) => x !== i) : [...draft.weekdays, i] })}
                      className="press h-11 rounded-xl border-0 text-sm font-semibold"
                      style={{ color: on ? '#fff' : 'var(--ink)', background: on ? 'var(--accent)' : 'var(--surface-soft)' }}
                    >
                      {label}
                    </button>
                  )
                })}
              </div>
            )}
            {draft.kind === 'times_per_week' && (
              <div className="flex items-center gap-2.5">
                <input className="field num" style={{ width: 90 }} type="number" min={1} max={7} value={draft.n} aria-label="จำนวนครั้งต่อสัปดาห์" onChange={(e) => patch({ n: e.target.value })} />
                <span className="text-[15px]">ครั้งต่อสัปดาห์ วันไหนก็ได้</span>
              </div>
            )}
            {!isNew && (
              <p className="m-0 text-[13px] text-[var(--ink-soft)]">เปลี่ยนไม่ได้หลังสร้างเควส ถ้าต้องการให้ลบแล้วสร้างใหม่</p>
            )}
          </fieldset>

          <div className="flex flex-col gap-2">
            <label htmlFor="q-coins" className="text-sm font-semibold">
              Coins ที่ได้เมื่อครบเป้า
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              <input id="q-coins" className="field num" style={{ width: 100 }} type="number" min={0} max={1000} value={draft.coins} onChange={(e) => patch({ coins: e.target.value })} />
              {(
                [
                  ['ง่าย', presets.easy],
                  ['ปานกลาง', presets.mid],
                  ['ยาก', presets.hard],
                ] as const
              ).map(([label, v]) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => patch({ coins: String(v) })}
                  className="press h-11 rounded-full border border-[var(--line)] bg-[var(--surface)] px-3 text-[13px] font-semibold text-[var(--ink)]"
                >
                  {label} {v}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-sm font-semibold">ตัวอย่างในหน้าวันนี้</span>
            <div className="pane flex flex-col gap-1.5 px-4 py-3.5" style={{ borderRadius: 18 }}>
              <div className="flex items-center gap-2 text-[13px] text-[var(--ink-soft)]">
                <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: previewColor }} />
                {catById.get(draft.categoryId)?.name ?? 'ไม่มีหมวด'}
                <span className="ml-auto inline-flex items-center gap-1 font-semibold text-[var(--ink)]">
                  <CoinIcon size={14} />
                  <span className="num">{Number(draft.coins) || 0}</span>
                </span>
              </div>
              <span className="text-[17px] font-semibold">{draft.title || 'ชื่อเควส'}</span>
              <span className="text-[13px] text-[var(--ink-soft)]">{previewLine}</span>
            </div>
          </div>

          {changedRule && (
            <p role="status" className="m-0 text-[13px] font-semibold text-[#9A5B12]">
              มีผลกับบันทึกครั้งต่อไปของรอบนี้
            </p>
          )}

          <div className="flex gap-2">
            <Button type="submit" loading={save.isPending} className="h-12 flex-1 rounded-2xl text-base">
              {isNew ? 'สร้างเควส' : 'บันทึกการแก้ไข'}
            </Button>
            {!isNew && (
              <Button variant="secondary" className="h-12 rounded-2xl text-[var(--danger)]" onClick={() => setConfirmHide(true)}>
                ลบเควส
              </Button>
            )}
          </div>
          {msg && (
            <p role={msg.error ? 'alert' : 'status'} className="m-0 text-sm font-semibold" style={{ color: msg.error ? 'var(--danger)' : '#1F6B66' }}>
              {msg.text}
            </p>
          )}
        </form>
      </Glass>

      <Dialog open={confirmHide} title="ซ่อนเควสนี้?" onClose={() => setConfirmHide(false)}>
        <p className="mb-4 mt-0 text-[15px] text-[var(--ink-soft)]">ซ่อนเควส “{selected?.title}” — สถิติย้อนหลังยังอยู่</p>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setConfirmHide(false)}>
            ไม่ซ่อน
          </Button>
          <Button variant="danger" loading={hide.isPending} onClick={() => selected && hide.mutate(selected.id)}>
            ซ่อนเควส
          </Button>
        </div>
      </Dialog>
    </div>
  )
}
