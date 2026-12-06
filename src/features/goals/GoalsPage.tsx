import { useEffect, useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { callRpc, RpcError } from '../../lib/api/rpc'
import { errorMessage, isSilentRefetch } from '../../lib/api/errors'
import { queryKeys } from '../../lib/api/queries'
import { formatDateShort, formatNumber } from '../../lib/format'
import { Button, CoinFloat, CoinIcon, Dialog, Glass, Icon, QueryError, Skeleton, useToast, type CoinFloatItem } from '../../components/ui'
import { useToday } from '../today/useToday'
import { historyKey } from '../rewards/useRewards'
import { TONE_STYLE, countdown } from './countdown'
import { HORIZONS, HORIZON_KEYS, bangkokYmd, byDue, goalsKey, useGoals, type Goal, type Horizon } from './useGoals'

const signed = (n: number) => (n < 0 ? `−${formatNumber(-n)}` : `+${formatNumber(n)}`)
const codeOf = (e: unknown) => (e instanceof RpcError ? e.code : undefined)

interface FormState {
  title: string
  horizon: Horizon
  due: string
  bonus: string
}
const emptyForm = (h: Horizon = 'short'): FormState => ({ title: '', horizon: h, due: '', bonus: String(HORIZONS[h].bonus) })

/** ฟอร์มเดียวใช้ทั้งเพิ่ม (ด้านบน) และแก้ไข (Dialog) */
function GoalForm({ value, onChange, onSubmit, busy, error, submitLabel, idPrefix }: {
  value: FormState
  onChange: (v: FormState) => void
  onSubmit: () => void
  busy: boolean
  error: string | null
  submitLabel: string
  idPrefix: string
}) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit()
      }}
      className="flex flex-wrap items-end gap-3"
    >
      <div className="flex min-w-[240px] flex-[3_1_240px] flex-col gap-1.5">
        <label htmlFor={`${idPrefix}-title`} className="text-sm font-semibold">
          เป้าหมาย
        </label>
        <input
          id={`${idPrefix}-title`}
          className="field"
          value={value.title}
          maxLength={120}
          placeholder="เช่น อ่านชีวะครบทุกบทรอบแรก"
          aria-invalid={error ? true : undefined}
          onChange={(e) => onChange({ ...value, title: e.target.value })}
          style={error ? { borderColor: '#B04A4A' } : undefined}
        />
      </div>
      <fieldset className="m-0 flex min-w-[220px] flex-[2_1_220px] flex-col gap-1.5 border-0 p-0">
        <legend className="mb-1.5 text-sm font-semibold">ระยะ</legend>
        <div className="flex gap-[3px] rounded-[15px] bg-[var(--track)] p-[3px]">
          {HORIZON_KEYS.map((h) => (
            <button
              key={h}
              type="button"
              aria-pressed={value.horizon === h}
              onClick={() => onChange({ ...value, horizon: h, bonus: String(HORIZONS[h].bonus) })}
              className="press h-11 flex-1 rounded-[12px] border-0 text-sm font-semibold"
              style={{ color: value.horizon === h ? 'var(--ink)' : 'var(--ink-soft)', background: value.horizon === h ? 'var(--surface-strong)' : 'transparent' }}
            >
              {HORIZONS[h].short}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="flex min-w-[160px] flex-[1_1_160px] flex-col gap-1.5">
        <label htmlFor={`${idPrefix}-due`} className="text-sm font-semibold">
          วันกำหนด (ไม่ใส่ก็ได้)
        </label>
        <input id={`${idPrefix}-due`} className="field num" type="date" value={value.due} onChange={(e) => onChange({ ...value, due: e.target.value })} />
      </div>
      <div className="flex min-w-[110px] flex-[0_1_110px] flex-col gap-1.5">
        <label htmlFor={`${idPrefix}-bonus`} className="text-sm font-semibold">
          โบนัส Coins
        </label>
        <input id={`${idPrefix}-bonus`} className="field num" type="number" inputMode="numeric" min={0} max={10000} value={value.bonus} onChange={(e) => onChange({ ...value, bonus: e.target.value })} />
      </div>
      <Button type="submit" loading={busy} className="h-[46px] px-5">
        {submitLabel}
      </Button>
      {error ? (
        <p role="alert" className="m-0 basis-full text-sm font-semibold text-[var(--danger)]">
          {error}
        </p>
      ) : null}
    </form>
  )
}

function validate(f: FormState): { ok: true; row: { title: string; horizon: Horizon; due_date: string | null; bonus_coins: number } } | { ok: false; error: string } {
  const title = f.title.trim()
  if (!title) return { ok: false, error: 'ตั้งชื่อเป้าหมายก่อนเพิ่ม' }
  const bonus = Number(f.bonus)
  if (f.bonus.trim() === '' || !Number.isInteger(bonus) || bonus < 0 || bonus > 10000) return { ok: false, error: 'โบนัส Coins ต้องเป็นจำนวนเต็ม 0–10,000' }
  return { ok: true, row: { title, horizon: f.horizon, due_date: f.due || null, bonus_coins: bonus } }
}

export function GoalsPage() {
  const qc = useQueryClient()
  const toast = useToast()
  const today = useToday()
  const goalsQ = useGoals()
  const goals = goalsQ.data ?? []
  const day = today.data?.day
  const balance = today.data?.balance ?? 0

  const [form, setForm] = useState<FormState>(emptyForm())
  const [formError, setFormError] = useState<string | null>(null)
  const [added, setAdded] = useState<string | null>(null)
  const [editing, setEditing] = useState<Goal | null>(null)
  const [editForm, setEditForm] = useState<FormState>(emptyForm())
  const [editError, setEditError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<Goal | null>(null)
  const [doneOpen, setDoneOpen] = useState(true)
  const [floats, setFloats] = useState<CoinFloatItem[]>([])
  const [pulse, setPulse] = useState(false)
  const floatId = useRef(0)

  useEffect(() => {
    if (!added) return
    const t = setTimeout(() => setAdded(null), 3000)
    return () => clearTimeout(t)
  }, [added])

  function showDelta(delta: number) {
    if (delta === 0) return
    const id = ++floatId.current
    setFloats((c) => [...c, { id, text: signed(delta), gain: delta > 0 }])
    setPulse(true)
    setTimeout(() => setFloats((c) => c.filter((f) => f.id !== id)), 1300)
    setTimeout(() => setPulse(false), 250)
  }

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: goalsKey })
    void qc.invalidateQueries({ queryKey: queryKeys.today })
    void qc.invalidateQueries({ queryKey: historyKey })
    void qc.invalidateQueries({ queryKey: ['stats'] })
  }

  const toggle = useMutation({
    mutationFn: (g: Goal) => callRpc<{ coins_delta: number }>(g.done_at ? 'uncomplete_goal' : 'complete_goal', { p_goal_id: g.id }),
    onSuccess: (r) => showDelta(r.coins_delta),
    onError: (e) => {
      const code = codeOf(e)
      if (!isSilentRefetch(code)) toast.show(errorMessage(code), 'error')
    },
    onSettled: refresh,
  })

  const add = useMutation({
    mutationFn: async (row: object) => {
      const { error } = await supabase.from('goals').insert(row)
      if (error) throw error
    },
    onSuccess: () => {
      setAdded(`เพิ่มในเป้า${HORIZONS[form.horizon].title}แล้ว`)
      setForm((f) => ({ ...emptyForm(f.horizon) }))
      refresh()
    },
    onError: (e) => setFormError(errorMessage((e as { code?: string }).code)),
  })

  const save = useMutation({
    mutationFn: async ({ id, row }: { id: string; row: object }) => {
      const { error } = await supabase.from('goals').update(row).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      setEditing(null)
      refresh()
    },
    onError: (e) => setEditError(errorMessage((e as { code?: string }).code)),
  })

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('goals').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      setDeleting(null)
      refresh()
    },
    onError: (e) => toast.show(errorMessage((e as { code?: string }).code), 'error'),
  })

  function submitAdd() {
    const v = validate(form)
    if (!v.ok) return setFormError(v.error)
    setFormError(null)
    add.mutate(v.row)
  }
  function submitEdit() {
    if (!editing) return
    const v = validate(editForm)
    if (!v.ok) return setEditError(v.error)
    setEditError(null)
    save.mutate({ id: editing.id, row: v.row })
  }
  function openEdit(g: Goal) {
    setEditing(g)
    setEditError(null)
    setEditForm({ title: g.title, horizon: g.horizon, due: g.due_date ?? '', bonus: String(g.bonus_coins) })
  }

  const open = goals.filter((g) => !g.done_at)
  const done = goals.filter((g) => g.done_at).sort((a, b) => (b.done_at ?? '').localeCompare(a.done_at ?? ''))
  const doneCoins = done.reduce((s, g) => s + g.bonus_coins, 0)
  const next = day ? [...open].filter((g) => g.due_date).sort(byDue)[0] : undefined
  const nextCd = next && day ? countdown(day, next.due_date) : null

  return (
    <>
      <div className="flex flex-wrap items-end gap-4 px-1.5 pt-2">
        <div className="min-w-[280px] flex-[1_1_320px]">
          <h1 className="m-0 text-4xl font-bold tracking-tight">เป้าหมาย</h1>
          <p className="m-0 mt-1 text-[15px] text-[var(--ink-soft)]">
            สำเร็จแล้ว {done.length} จาก {goals.length} เป้า ติ๊กเมื่อทำสำเร็จแล้วรับโบนัส Coins ทันที
          </p>
          {next && nextCd ? (
            <p className="m-0 mt-0.5 text-[15px]">
              ใกล้กำหนดที่สุด: <strong className="font-semibold">{next.title}</strong>{' '}
              <span className="font-semibold" style={{ color: TONE_STYLE[nextCd.tone].color }}>
                {nextCd.text}
              </span>
            </p>
          ) : null}
        </div>
        <Glass radius={18} className="relative flex items-center gap-2.5 px-4 py-2.5">
          <CoinIcon size={28} />
          <span aria-live="polite" className="num text-[28px] font-bold" style={{ transform: pulse ? 'scale(1.06)' : 'scale(1)', transition: 'transform .2s' }}>
            {formatNumber(balance)}
          </span>
          <span className="text-[13px] text-[var(--ink-soft)]">Coins</span>
          <CoinFloat items={floats} />
        </Glass>
      </div>

      <Glass as="section" aria-labelledby="add-h" radius={24} className="flex flex-col gap-3 px-5 py-[18px]">
        <h2 id="add-h" className="m-0 text-[17px] font-bold">
          เพิ่มเป้าหมาย
        </h2>
        <GoalForm value={form} onChange={(v) => { setForm(v); setFormError(null) }} onSubmit={submitAdd} busy={add.isPending} error={formError} submitLabel="เพิ่มเป้าหมาย" idPrefix="g" />
        {added ? (
          <p role="status" className="m-0 text-sm font-semibold text-[#1F6B66]">
            {added}
          </p>
        ) : null}
      </Glass>

      {goalsQ.isPending ? <Skeleton rows={3} /> : null}
      {goalsQ.isError ? (
        <Glass className="p-5">
          <QueryError message="โหลดเป้าหมายไม่สำเร็จ" onRetry={() => void goalsQ.refetch()} />
        </Glass>
      ) : null}

      {goalsQ.isSuccess ? (
        <div className="flex flex-wrap items-start gap-4">
          {HORIZON_KEYS.map((h) => {
            const list = open.filter((g) => g.horizon === h).sort(byDue)
            const hz = HORIZONS[h]
            return (
              <Glass key={h} as="section" aria-label={`เป้าหมาย${hz.title}`} radius={26} className="box-border flex min-w-0 flex-[1_1_260px] flex-col gap-2.5 p-[18px]">
                <div className="flex items-center gap-2.5 px-1">
                  <span aria-hidden="true" className="h-7 w-2.5 rounded-full" style={{ background: hz.color }} />
                  <div className="flex flex-1 flex-col">
                    <h2 className="m-0 text-[19px] font-bold">{hz.title}</h2>
                    <span className="text-[13px] text-[var(--ink-soft)]">{hz.hint}</span>
                  </div>
                  <span className="num text-[15px] font-bold text-[var(--ink-soft)]">{list.length}</span>
                </div>
                {list.map((g) => {
                  const cd = day ? countdown(day, g.due_date) : null
                  const tone = cd ? TONE_STYLE[cd.tone] : null
                  return (
                    <Glass key={g.id} pane className="relative flex items-start gap-2.5 py-3 pl-2.5 pr-3">
                      <button
                        type="button"
                        aria-pressed={false}
                        disabled={toggle.isPending}
                        onClick={() => toggle.mutate(g)}
                        aria-label={`ติ๊กว่าทำเป้าหมายสำเร็จ ${g.title} ได้ ${g.bonus_coins} Coins`}
                        className="press grid h-11 w-11 flex-none place-items-center rounded-full border-0 bg-transparent"
                      >
                        <span className="h-[26px] w-[26px] rounded-full bg-[var(--surface)]" style={{ border: `2px solid ${hz.color}` }} />
                      </button>
                      <div className="flex min-w-0 flex-1 flex-col gap-1.5 pt-0.5">
                        <span className="pr-[88px] text-base font-semibold leading-snug" style={{ overflowWrap: 'anywhere' }}>
                          {g.title}
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {cd && tone ? (
                            <span className="rounded-full px-2.5 py-[3px] text-[13px] font-semibold" style={{ color: tone.color, background: tone.bg }}>
                              {cd.text}
                            </span>
                          ) : null}
                          {g.due_date ? <span className="num text-[13px] text-[var(--ink-soft)]">{formatDateShort(g.due_date)}</span> : null}
                          <span className="ml-auto inline-flex items-center gap-1 text-[13px] font-bold">
                            <CoinIcon size={13} />+{formatNumber(g.bonus_coins)}
                          </span>
                        </div>
                      </div>
                      <div className="absolute right-0.5 top-0.5 flex">
                        <button type="button" onClick={() => openEdit(g)} aria-label={`แก้ไขเป้าหมาย ${g.title}`} className="press grid h-11 w-11 place-items-center rounded-[10px] border-0 bg-transparent text-[var(--ink-soft)]">
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
                          </svg>
                        </button>
                        <button type="button" onClick={() => setDeleting(g)} aria-label={`ลบเป้าหมาย ${g.title}`} className="press grid h-11 w-11 place-items-center rounded-[10px] border-0 bg-transparent text-[var(--ink-soft)]">
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" />
                          </svg>
                        </button>
                      </div>
                    </Glass>
                  )
                })}
                {list.length === 0 ? <p className="m-0 px-1.5 py-3 text-sm leading-relaxed text-[var(--ink-soft)]">ยังไม่มีเป้า{hz.title} เลือกระยะนี้ในฟอร์มด้านบนแล้วเพิ่มได้เลย</p> : null}
              </Glass>
            )
          })}
        </div>
      ) : null}

      {goalsQ.isSuccess ? (
        <Glass as="section" aria-labelledby="done-h" radius={24} className="flex flex-col gap-2 px-[18px] py-3.5">
          <button type="button" onClick={() => setDoneOpen((o) => !o)} aria-expanded={doneOpen} aria-controls="done-list" className="flex min-h-11 items-center gap-2.5 border-0 bg-transparent px-1 text-left text-[var(--ink)]">
            <Icon name="chevron-right" size={18} style={{ transform: doneOpen ? 'rotate(90deg)' : 'rotate(0deg)', transition: 'transform .2s ease' }} />
            <h2 id="done-h" className="m-0 text-[17px] font-bold">
              สำเร็จแล้ว {done.length} เป้า
            </h2>
            <span className="ml-auto text-[13px] text-[var(--ink-soft)]">
              ได้โบนัสรวม <span className="num font-bold text-[var(--ink)]">{formatNumber(doneCoins)}</span> Coins
            </span>
          </button>
          {doneOpen ? (
            <div id="done-list" className="flex flex-col">
              {done.length === 0 ? <p className="m-0 border-t border-[var(--line-soft)] py-3 text-sm text-[var(--ink-soft)]">ยังไม่มีเป้าที่สำเร็จ ติ๊กเป้าด้านบนเมื่อทำสำเร็จได้เลย</p> : null}
              {done.map((g) => (
                <div key={g.id} className="flex min-h-12 items-center gap-2.5 border-t border-[var(--line-soft)]">
                  <button
                    type="button"
                    aria-pressed={true}
                    disabled={toggle.isPending}
                    onClick={() => toggle.mutate(g)}
                    aria-label={`ยกเลิกการติ๊ก ${g.title} คืน ${g.bonus_coins} Coins`}
                    className="press grid h-11 w-11 flex-none place-items-center rounded-full border-0 bg-transparent"
                  >
                    <span className="grid h-[26px] w-[26px] place-items-center rounded-full" style={{ background: HORIZONS[g.horizon].color }}>
                      <Icon name="check" size={14} stroke="#FFFFFF" strokeWidth={3.2} />
                    </span>
                  </button>
                  <span className="min-w-0 flex-1 text-[15px] line-through opacity-70" style={{ overflowWrap: 'anywhere' }}>
                    {g.title}
                  </span>
                  <span className="whitespace-nowrap text-[13px] text-[var(--ink-soft)]">
                    {HORIZONS[g.horizon].title}, สำเร็จ {formatDateShort(bangkokYmd(g.done_at as string))}
                  </span>
                  <button type="button" onClick={() => setDeleting(g)} aria-label={`ลบเป้าหมาย ${g.title}`} className="press grid h-11 w-11 place-items-center rounded-[10px] border-0 bg-transparent text-[var(--ink-soft)]">
                    <Icon name="close" size={14} />
                  </button>
                </div>
              ))}
            </div>
          ) : null}
        </Glass>
      ) : null}

      <Dialog open={editing !== null} title="แก้ไขเป้าหมาย" onClose={() => setEditing(null)}>
        <GoalForm value={editForm} onChange={(v) => { setEditForm(v); setEditError(null) }} onSubmit={submitEdit} busy={save.isPending} error={editError} submitLabel="บันทึก" idPrefix="ge" />
      </Dialog>

      <Dialog open={deleting !== null} title="ลบเป้าหมาย" onClose={() => setDeleting(null)}>
        <p className="m-0 mb-4 text-[15px]">
          ลบ “{deleting?.title}”?
          {deleting?.done_at ? ' Coins ที่ได้ไปแล้วยังอยู่' : ''}
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setDeleting(null)}>
            ยกเลิก
          </Button>
          <Button variant="danger" loading={remove.isPending} onClick={() => deleting && remove.mutate(deleting.id)}>
            ลบเป้าหมาย
          </Button>
        </div>
      </Dialog>
    </>
  )
}
