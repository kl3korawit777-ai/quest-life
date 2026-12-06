import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { callRpc, RpcError } from '../../lib/api/rpc'
import { errorMessage } from '../../lib/api/errors'
import { queryKeys } from '../../lib/api/queries'
import { formatDateShort, formatNumber } from '../../lib/format'
import { Button, Dialog, Glass, useToast } from '../../components/ui'
import { useToday } from '../today/useToday'
import { REWARD_ICONS, DEFAULT_ICON, iconPath } from './rewardIcons'
import { historyKey, rewardsKey, useCoinHistory, useRewardsList, type Reward, type RewardType } from './useRewards'

const TYPE_OPTIONS: readonly { value: RewardType; label: string }[] = [
  { value: 'repeat', label: 'เรื่อย ๆ' },
  { value: 'once', label: 'ครั้งเดียว' },
  { value: 'stock', label: 'จำกัดจำนวน' },
]

function soldOut(r: Reward) {
  return r.type !== 'repeat' && (r.stock_remaining ?? 0) <= 0
}
function typeText(r: Reward) {
  if (soldOut(r)) return 'แลกครบแล้ว'
  if (r.type === 'repeat') return 'แลกได้เรื่อย ๆ'
  if (r.type === 'once') return 'ครั้งเดียว'
  return `เหลือ ${r.stock_remaining} ครั้ง`
}
function codeOf(e: unknown): string | undefined {
  const x = e as { code?: string; message?: string } | null
  return x?.code === 'P0001' ? x.message : x?.code
}
const signed = (n: number) => (n < 0 ? `−${formatNumber(-n)}` : `+${formatNumber(n)}`)

export function RewardsPage() {
  const queryClient = useQueryClient()
  const toast = useToast()
  const today = useToday()
  const rewards = useRewardsList()
  const history = useCoinHistory()

  const balance = today.data?.balance ?? 0
  const list = rewards.data ?? []
  const firstPage = history.data?.pages[0]
  const items = history.data?.pages.flatMap((p) => p.items) ?? []

  const [asking, setAsking] = useState<string | null>(null)
  const [menuFor, setMenuFor] = useState<string | null>(null)
  const [editing, setEditing] = useState<Reward | null>(null)
  const [hiding, setHiding] = useState<Reward | null>(null)

  const refreshAll = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.today })
    void queryClient.invalidateQueries({ queryKey: rewardsKey })
    void queryClient.invalidateQueries({ queryKey: historyKey })
  }

  const redeem = useMutation({
    mutationFn: (r: Reward) => callRpc<{ balance: number }>('redeem_reward', { p_reward_id: r.id }),
    onSuccess: (_d, r) => toast.show(`แลก “${r.title}” แล้ว`),
    onError: (e) => toast.show(e instanceof RpcError ? e.message : errorMessage(undefined), 'error'),
    onSettled: () => {
      setAsking(null)
      refreshAll()
    },
  })

  // ฟอร์มเพิ่มรางวัล
  const [title, setTitle] = useState('')
  const [cost, setCost] = useState('200')
  const [type, setType] = useState<RewardType>('repeat')
  const [stock, setStock] = useState('3')
  const [icon, setIcon] = useState(DEFAULT_ICON)
  const [msg, setMsg] = useState<{ text: string; error: boolean } | null>(null)

  const add = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('rewards').insert({
        title: title.trim(),
        icon_key: icon,
        cost: Number(cost),
        type,
        stock_remaining: type === 'repeat' ? null : type === 'once' ? 1 : Number(stock),
      })
      if (error) throw error
    },
    onSuccess: () => {
      setTitle('')
      setMsg({ text: 'เพิ่มรางวัลแล้ว', error: false })
      refreshAll()
    },
    onError: (e) => setMsg({ text: errorMessage(codeOf(e)), error: true }),
  })

  function submitAdd(e: React.FormEvent) {
    e.preventDefault()
    const c = Number(cost)
    const s = Number(stock)
    if (!title.trim()) return setMsg({ text: 'ตั้งชื่อรางวัลก่อน', error: true })
    if (!Number.isInteger(c) || c < 1 || c > 1000000) return setMsg({ text: 'ราคาต้องเป็นจำนวนเต็ม 1–1,000,000', error: true })
    if (type === 'stock' && (!Number.isInteger(s) || s < 1 || s > 10000)) return setMsg({ text: 'จำนวนครั้งต้องเป็น 1–10,000', error: true })
    setMsg(null)
    add.mutate()
  }

  const hide = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('rewards').update({ archived_at: new Date().toISOString() }).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => toast.show('ซ่อนรางวัลแล้ว'),
    onError: (e) => toast.show(errorMessage(codeOf(e)), 'error'),
    onSettled: () => {
      setHiding(null)
      refreshAll()
    },
  })

  const affordable = list.filter((r) => balance >= r.cost && !soldOut(r)).length

  return (
    <div className="flex min-w-0 flex-wrap items-start gap-5">
      <div className="flex min-w-0 flex-[999_1_460px] flex-col gap-5">
        <Glass as="section" aria-labelledby="w-h" className="flex flex-wrap items-center gap-6 p-6">
          <div className="flex flex-[1_1_220px] flex-col gap-1">
            <h1 id="w-h" className="m-0 text-base font-semibold text-[var(--ink-soft)]">
              Coins คงเหลือ
            </h1>
            <div className="flex items-center gap-3">
              <svg width="48" height="48" viewBox="0 0 44 44" aria-hidden="true">
                <circle cx="22" cy="22" r="20" fill="var(--coin)" />
                <circle cx="22" cy="22" r="13.5" fill="none" stroke="var(--coin-deep)" strokeWidth="2.5" />
                <circle cx="22" cy="22" r="20" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="2" />
              </svg>
              <span
                className="num text-[72px] font-bold leading-none tracking-[-2px]"
                aria-live="polite"
                style={{ color: balance < 0 ? 'var(--danger)' : undefined }}
              >
                {balance < 0 ? `−${formatNumber(-balance)}` : formatNumber(balance)}
              </span>
            </div>
            {balance < 0 && (
              <p role="status" className="m-0 text-sm font-semibold text-[var(--danger)]">
                ยอดติดลบ แลกรางวัลไม่ได้จนกว่ายอดจะพอ
              </p>
            )}
          </div>
          <div className="flex gap-2.5">
            <div className="pane flex flex-col gap-0.5 px-[18px] py-3.5" style={{ borderRadius: 18 }}>
              <span className="num text-2xl font-bold text-[#1F6B66]">+{formatNumber(firstPage?.earned_total ?? 0)}</span>
              <span className="text-[13px] text-[var(--ink-soft)]">ได้มาทั้งหมด</span>
            </div>
            <div className="pane flex flex-col gap-0.5 px-[18px] py-3.5" style={{ borderRadius: 18 }}>
              <span className="num text-2xl font-bold">−{formatNumber(firstPage?.spent_total ?? 0)}</span>
              <span className="text-[13px] text-[var(--ink-soft)]">ใช้แลกไปแล้ว</span>
            </div>
          </div>
        </Glass>

        <Glass as="section" aria-labelledby="shop-h" className="flex flex-col gap-3.5 p-[22px]">
          <div className="flex items-baseline justify-between gap-3 px-1">
            <h2 id="shop-h" className="m-0 text-xl font-bold">
              ร้านรางวัลของคุณ
            </h2>
            <span className="text-sm text-[var(--ink-soft)]">แลกได้ตอนนี้ {affordable} อย่าง</span>
          </div>
          {rewards.isSuccess && list.length === 0 && (
            <p className="m-0 px-1 text-[15px] text-[var(--ink-soft)]">ยังไม่มีรางวัล เพิ่มรางวัลแรกได้จากฟอร์มด้านขวา</p>
          )}
          {rewards.isError && (
            <p role="alert" className="m-0 px-1 text-[15px] font-semibold text-[var(--danger)]">
              โหลดรางวัลไม่สำเร็จ
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            {list.map((r) => {
              const out = soldOut(r)
              const short = balance < r.cost
              const pct = Math.max(0, Math.min(100, Math.round((balance / r.cost) * 100)))
              return (
                <div key={r.id} className="pane flex min-w-0 flex-[1_1_200px] flex-col gap-2.5 p-4" style={{ borderRadius: 20, opacity: out ? 0.55 : 1 }}>
                  <div className="flex items-start justify-between gap-2">
                    <span aria-hidden="true" className="grid h-12 w-12 place-items-center rounded-2xl bg-[rgba(233,162,59,0.18)]">
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#9A5B12" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                        <path d={iconPath(r.icon_key)} />
                      </svg>
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="rounded-full bg-[rgba(19,48,58,0.07)] px-2.5 py-1 text-xs font-semibold text-[var(--ink-soft)]">{typeText(r)}</span>
                      <button
                        type="button"
                        className="press grid h-11 w-11 place-items-center rounded-xl border-0 bg-transparent text-[var(--ink-soft)]"
                        aria-label={`เมนูของ ${r.title}`}
                        aria-expanded={menuFor === r.id}
                        onClick={() => setMenuFor(menuFor === r.id ? null : r.id)}
                      >
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                          <circle cx="5" cy="12" r="1.8" />
                          <circle cx="12" cy="12" r="1.8" />
                          <circle cx="19" cy="12" r="1.8" />
                        </svg>
                      </button>
                    </span>
                  </div>
                  {menuFor === r.id && (
                    <div className="flex gap-1.5">
                      <Button variant="secondary" className="flex-1" onClick={() => { setEditing(r); setMenuFor(null) }}>
                        แก้ไข
                      </Button>
                      <Button variant="secondary" className="flex-1" onClick={() => { setHiding(r); setMenuFor(null) }}>
                        ซ่อน
                      </Button>
                    </div>
                  )}
                  <span className="min-h-11 text-base font-semibold">{r.title}</span>
                  <div className="flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[rgba(19,48,58,0.1)]" role="img" aria-label={`มี Coins ${pct}% ของราคา`}>
                      <div className="h-full rounded-full" style={{ width: `${pct}%`, background: 'var(--coin)' }} />
                    </div>
                    <span className="num whitespace-nowrap text-sm font-bold">{formatNumber(r.cost)}</span>
                  </div>
                  {asking === r.id ? (
                    <div className="flex flex-col gap-1.5">
                      <span className="text-[13px]">ใช้ {formatNumber(r.cost)} Coins แลก?</span>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          className="press h-11 flex-1 rounded-xl border-0 text-sm font-bold text-[var(--ink)]"
                          style={{ background: 'var(--coin)' }}
                          disabled={redeem.isPending}
                          aria-busy={redeem.isPending || undefined}
                          onClick={() => redeem.mutate(r)}
                        >
                          ยืนยันแลก
                        </button>
                        <Button variant="secondary" disabled={redeem.isPending} onClick={() => setAsking(null)}>
                          ยกเลิก
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="press h-11 rounded-xl border-0 text-sm font-bold text-[var(--ink)] disabled:cursor-not-allowed"
                      style={{ background: short || out ? 'rgba(19,48,58,0.08)' : 'var(--coin)' }}
                      disabled={short || out}
                      onClick={() => setAsking(r.id)}
                    >
                      {out ? 'แลกครบแล้ว' : short ? `ขาดอีก ${formatNumber(r.cost - balance)}` : 'แลกรางวัล'}
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        </Glass>
      </div>

      <aside className="flex min-w-0 flex-[1_1_320px] flex-col gap-5">
        <Glass as="section" aria-labelledby="add-h" className="p-6">
          <form onSubmit={submitAdd} className="flex flex-col gap-3.5">
            <h2 id="add-h" className="m-0 text-lg font-bold">
              เพิ่มรางวัล
            </h2>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="r-name" className="text-sm font-semibold">
                ชื่อรางวัล
              </label>
              <input id="r-name" className="field" maxLength={60} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="เช่น ไปคาเฟ่วันอาทิตย์" />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="r-cost" className="text-sm font-semibold">
                ราคา (Coins)
              </label>
              <input id="r-cost" className="field num" type="number" min={1} value={cost} onChange={(e) => setCost(e.target.value)} />
            </div>
            <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
              <legend className="mb-1.5 text-sm font-semibold">แลกได้</legend>
              <div role="group" aria-label="ชนิดการแลก" className="flex gap-1 rounded-2xl bg-[rgba(19,48,58,0.08)] p-1">
                {TYPE_OPTIONS.map((t) => (
                  <button
                    key={t.value}
                    type="button"
                    aria-pressed={type === t.value}
                    onClick={() => setType(t.value)}
                    className="press min-h-11 flex-1 rounded-xl border-0 px-1.5 text-[13px] font-semibold"
                    style={{ color: type === t.value ? 'var(--ink)' : 'var(--ink-soft)', background: type === t.value ? 'rgba(255,255,255,0.9)' : 'transparent' }}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              {type === 'stock' && (
                <div className="flex items-center gap-2.5">
                  <input className="field num" style={{ width: 90 }} type="number" min={1} value={stock} aria-label="จำนวนครั้งที่แลกได้" onChange={(e) => setStock(e.target.value)} />
                  <span className="text-[15px]">ครั้ง</span>
                </div>
              )}
            </fieldset>
            <IconPicker value={icon} onChange={setIcon} />
            <Button type="submit" loading={add.isPending} className="h-12 rounded-2xl text-base">
              เพิ่มรางวัล
            </Button>
            {msg && (
              <p role={msg.error ? 'alert' : 'status'} className="m-0 text-sm font-semibold" style={{ color: msg.error ? 'var(--danger)' : '#1F6B66' }}>
                {msg.text}
              </p>
            )}
          </form>
        </Glass>

        <Glass as="section" aria-labelledby="lg-h" className="flex flex-col gap-1.5 p-6">
          <h2 id="lg-h" className="m-0 mb-1.5 text-lg font-bold">
            ประวัติ Coins
          </h2>
          {history.isSuccess && items.length === 0 && <p className="m-0 text-[15px] text-[var(--ink-soft)]">ยังไม่มีรายการ</p>}
          <ul className="m-0 flex list-none flex-col p-0">
            {items.map((l) => (
              <li key={l.id} className="flex min-h-[42px] items-center gap-2.5 border-b border-[rgba(19,48,58,0.07)]">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-[15px]">{l.label}</span>
                  <span className="text-xs text-[var(--ink-soft)]">{formatDateShort(l.effective_date)}</span>
                </span>
                <span className="num text-[15px] font-bold" style={{ color: l.coins_delta > 0 ? '#1F6B66' : 'var(--ink)' }}>
                  {signed(l.coins_delta)}
                </span>
              </li>
            ))}
          </ul>
          {history.hasNextPage && (
            <Button variant="secondary" loading={history.isFetchingNextPage} onClick={() => void history.fetchNextPage()}>
              ดูเพิ่ม
            </Button>
          )}
        </Glass>
      </aside>

      <EditRewardDialog reward={editing} onClose={() => setEditing(null)} onSaved={refreshAll} />

      <Dialog open={hiding !== null} title="ซ่อนรางวัลนี้?" onClose={() => setHiding(null)}>
        <p className="mb-4 mt-0 text-[15px] text-[var(--ink-soft)]">ซ่อน “{hiding?.title}” — ประวัติการแลกเดิมยังอยู่</p>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setHiding(null)}>
            ไม่ซ่อน
          </Button>
          <Button variant="danger" loading={hide.isPending} onClick={() => hiding && hide.mutate(hiding.id)}>
            ซ่อนรางวัล
          </Button>
        </div>
      </Dialog>
    </div>
  )
}

function IconPicker({ value, onChange }: { value: string; onChange: (k: string) => void }) {
  return (
    <fieldset className="m-0 border-0 p-0">
      <legend className="mb-2 text-sm font-semibold">ไอคอน</legend>
      <div className="grid grid-cols-6 gap-1.5">
        {Object.entries(REWARD_ICONS).map(([k, [name, d]]) => (
          <button
            key={k}
            type="button"
            aria-pressed={value === k}
            aria-label={name}
            onClick={() => onChange(k)}
            className="press grid h-11 place-items-center rounded-xl bg-white/60"
            style={{ border: value === k ? '2px solid var(--accent)' : '1px solid rgba(255,255,255,0.8)' }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--ink)" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={d} />
            </svg>
          </button>
        ))}
      </div>
    </fieldset>
  )
}

function EditRewardDialog({ reward, onClose, onSaved }: { reward: Reward | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast()
  const [title, setTitle] = useState('')
  const [cost, setCost] = useState('')
  const [stock, setStock] = useState('')
  const [icon, setIcon] = useState(DEFAULT_ICON)
  const [error, setError] = useState<string | null>(null)
  const [loadedId, setLoadedId] = useState<string | null>(null)

  // โหลดค่าตอนเปิดรางวัลใหม่ (ไม่ใช้ effect เพื่อไม่ให้ reset ตอน refetch)
  if (reward && reward.id !== loadedId) {
    setLoadedId(reward.id)
    setTitle(reward.title)
    setCost(String(reward.cost))
    setStock(reward.stock_remaining == null ? '' : String(reward.stock_remaining))
    setIcon(reward.icon_key)
    setError(null)
  }
  if (!reward && loadedId) setLoadedId(null)

  const save = useMutation({
    mutationFn: async () => {
      if (!reward) return
      const row: Record<string, unknown> = { title: title.trim(), cost: Number(cost), icon_key: icon }
      if (reward.type !== 'repeat') row.stock_remaining = Number(stock)
      const { error: e } = await supabase.from('rewards').update(row).eq('id', reward.id)
      if (e) throw e
    },
    onSuccess: () => {
      toast.show('บันทึกรางวัลแล้ว')
      onSaved()
      onClose()
    },
    onError: (e) => setError(errorMessage(codeOf(e))),
  })

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const c = Number(cost)
    const s = Number(stock)
    if (!title.trim()) return setError('ตั้งชื่อรางวัลก่อน')
    if (!Number.isInteger(c) || c < 1 || c > 1000000) return setError('ราคาต้องเป็นจำนวนเต็ม 1–1,000,000')
    if (reward && reward.type !== 'repeat' && (!Number.isInteger(s) || s < 0 || s > 10000)) return setError('จำนวนคงเหลือต้องเป็น 0–10,000')
    setError(null)
    save.mutate()
  }

  return (
    <Dialog open={reward !== null} title="แก้ไขรางวัล" onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="er-name" className="text-sm font-semibold">
            ชื่อรางวัล
          </label>
          <input id="er-name" className="field" maxLength={60} value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="er-cost" className="text-sm font-semibold">
            ราคา (Coins)
          </label>
          <input id="er-cost" className="field num" type="number" min={1} value={cost} onChange={(e) => setCost(e.target.value)} />
        </div>
        {reward && reward.type !== 'repeat' && (
          <div className="flex flex-col gap-1.5">
            <label htmlFor="er-stock" className="text-sm font-semibold">
              จำนวนครั้งที่เหลือ (เติมได้)
            </label>
            <input id="er-stock" className="field num" type="number" min={0} value={stock} onChange={(e) => setStock(e.target.value)} />
          </div>
        )}
        <IconPicker value={icon} onChange={setIcon} />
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
            บันทึกรางวัล
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
