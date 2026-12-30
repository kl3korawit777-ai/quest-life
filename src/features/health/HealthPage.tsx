import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button, Glass, QueryError, Skeleton, Switch, useToast } from '../../components/ui'
import { errorMessage } from '../../lib/api/errors'
import { queryKeys } from '../../lib/api/queries'
import { formatDateShort, formatNumber } from '../../lib/format'
import { supabase } from '../../lib/supabase'
import { HEALTH_RANGES, type HealthKey } from '../../../supabase/functions/ai/health'
import { callAi, useAiPref } from '../ai/useAi'
import type { TodayData } from '../today/useToday'
import { HealthExplorer } from './HealthExplorer'
import { GOALS, healthScore, scoreLabel } from './logic'
import { readHealthImage, useHealthLogs, useSaveHealth, type HealthLog } from './useHealth'

const FIELDS: { key: HealthKey; label: string }[] = [
  { key: 'steps', label: 'ก้าว' },
  { key: 'calories', label: 'แคลอรี่ (กิโลแคลอรี)' },
  { key: 'exercise_minutes', label: 'ออกกำลังกาย (นาที)' },
  { key: 'sleep_minutes', label: 'นอน (นาที)' },
  { key: 'heart_rate', label: 'ชีพจร (BPM)' },
  { key: 'stress', label: 'ความเครียด (0–100)' },
  { key: 'water', label: 'น้ำ (แก้ว)' },
  { key: 'energy', label: 'พลังงาน (1–5)' },
]
const QUESTIONS = ['สรุปสุขภาพของฉันวันนี้', 'ฉันควรปรับปรุงด้านไหนก่อนในวันนี้', 'เมื่อคืนฉันนอนพอไหม']

type Form = Record<HealthKey, string> & { note: string }

function toForm(row: HealthLog | undefined): Form {
  const f = { note: row?.note ?? '' } as Form
  for (const { key } of FIELDS) f[key] = row?.[key] == null ? '' : String(row[key])
  return f
}

function Assistant() {
  const toast = useToast()
  const pref = useAiPref('health', (code) => toast.show(errorMessage(code), 'error'))
  const [answer, setAnswer] = useState<{ q: string; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  async function ask(q: string) {
    setBusy(true)
    try {
      const r = await callAi({ mode: 'chat', messages: [{ role: 'user', content: q }] })
      setAnswer({ q, text: r.text })
    } catch (e) {
      toast.show(errorMessage((e as Error).message), 'error')
    }
    setBusy(false)
  }

  return (
    <Glass as="section" aria-labelledby="h-ai" className="flex flex-col gap-3 p-[22px]">
      <h2 id="h-ai" className="m-0 text-xl font-bold">
        ถาม Stella เรื่องสุขภาพ
      </h2>
      <div className="flex items-center gap-3">
        <span className="flex-1 text-[15px]">ให้ Stella เห็นตัวเลขสุขภาพ 7 วันล่าสุด</span>
        <Switch checked={pref.query.data ?? false} aria-label="ให้ Stella เห็นตัวเลขสุขภาพ 7 วันล่าสุด" disabled={!pref.query.isSuccess || pref.save.isPending} onChange={(v) => pref.save.mutate(v)} />
      </div>
      <p className="m-0 text-[13px] text-[var(--ink-soft)]">เมื่อเปิด ตัวเลขจะถูกส่งให้ Anthropic ตอนสรุปหรือแชท (โน้ตไม่ถูกส่ง) คำตอบไม่ใช่คำแนะนำทางการแพทย์</p>
      {pref.query.data && (
        <div className="flex flex-wrap gap-2">
          {QUESTIONS.map((q) => (
            <Button key={q} variant="secondary" disabled={busy} onClick={() => void ask(q)}>
              {q}
            </Button>
          ))}
        </div>
      )}
      <div aria-live="polite" className="flex flex-col gap-1">
        {busy && <p className="m-0 text-sm text-[var(--ink-soft)]">กำลังคิด…</p>}
        {answer && !busy && (
          <>
            <p className="m-0 text-[13px] font-semibold text-[var(--ink-soft)]">{answer.q}</p>
            <p className="m-0 whitespace-pre-wrap break-words text-[15px]">{answer.text}</p>
          </>
        )}
      </div>
    </Glass>
  )
}

export function HealthPage() {
  const toast = useToast()
  const logs = useHealthLogs()
  const save = useSaveHealth()
  const today = useQuery({
    queryKey: queryKeys.today,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_today')
      if (error) throw error
      return data as unknown as TodayData
    },
  })
  const [picked, setPicked] = useState<string | null>(null)
  const day = picked ?? today.data?.day ?? null
  const byDay = new Map((logs.data ?? []).map((r) => [r.day, r]))
  const row = day ? byDay.get(day) : undefined

  const [form, setForm] = useState<Form>(() => toForm(undefined))
  const [reading, setReading] = useState(false)
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  // เปลี่ยนวัน (หรือโหลดเสร็จครั้งแรก) → เติมฟอร์มจากบันทึกของวันนั้น
  useEffect(() => {
    setForm(toForm(row))
    setNotice(null)
  }, [day, logs.isSuccess]) // eslint-disable-line react-hooks/exhaustive-deps

  async function upload(file: File) {
    setReading(true)
    setNotice(null)
    try {
      const values = await readHealthImage(file)
      setForm((f) => {
        const next = { ...f }
        for (const [k, v] of Object.entries(values)) if (v != null) next[k as HealthKey] = String(v)
        return next
      })
      setNotice({ text: 'อ่านจากภาพแล้ว ตรวจตัวเลขและวันที่ก่อนกด “บันทึก”', error: false })
    } catch (e) {
      setNotice({ text: errorMessage((e as Error).message), error: true })
    }
    setReading(false)
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!day) return
    const next = { day, note: form.note.trim() } as HealthLog
    for (const { key, label } of FIELDS) {
      const raw = form[key].trim()
      const n = Number(raw)
      const [min, max] = HEALTH_RANGES[key]
      if (raw && (!Number.isInteger(n) || n < min || n > max)) return setNotice({ text: `${label} ต้องเป็นจำนวนเต็ม ${min}–${max}`, error: true })
      next[key] = raw ? n : null
    }
    save.mutate(next, {
      onSuccess: () => {
        setNotice(null)
        toast.show('บันทึกสุขภาพแล้ว')
      },
      onError: (err) => setNotice({ text: errorMessage((err as { code?: string }).code), error: true }),
    })
  }

  if (!day || logs.isPending) {
    if (today.isError || logs.isError)
      return <QueryError message="โหลดข้อมูลสุขภาพไม่สำเร็จ" onRetry={() => void Promise.all([today.refetch(), logs.refetch()])} />
    return <Skeleton rows={4} />
  }

  const score = row ? healthScore(row) : null

  return (
    <div className="flex flex-wrap items-start gap-5">
      <h1 className="m-0 flex-[1_1_100%] px-1.5 pt-2 text-4xl font-bold tracking-tight">สุขภาพ</h1>
      {logs.isError && <QueryError message="โหลดข้อมูลสุขภาพไม่สำเร็จ" onRetry={() => void logs.refetch()} />}

      <div className="flex min-w-0 flex-[999_1_440px] flex-col gap-5">
        <Glass as="section" aria-labelledby="h-score" className="flex flex-col gap-3 p-[22px]">
          <h2 id="h-score" className="m-0 text-xl font-bold">
            ภาพรวม {formatDateShort(day)}
          </h2>
          <p className="m-0 flex items-baseline gap-2">
            <span className="num text-6xl font-bold">{score ?? '--'}</span>
            <span className="text-base text-[var(--ink-soft)]">{score == null ? 'บันทึกอย่างน้อย 2 ค่าเพื่อดูคะแนน' : scoreLabel(score)}</span>
          </p>
          {(
            [
              ['steps', 'ก้าว', 'ก้าว'],
              ['calories', 'แคลอรี่', 'กิโลแคลอรี'],
              ['exercise_minutes', 'ออกกำลังกาย', 'นาที'],
            ] as const
          ).map(([key, label, unit]) => (
            <div key={key} className="flex flex-col gap-1">
              <div className="flex justify-between gap-2 text-sm">
                <span>{label}</span>
                <span className="num">
                  <b>{row?.[key] == null ? '--' : formatNumber(row[key])}</b> / {formatNumber(GOALS[key])} {unit}
                </span>
              </div>
              <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-[var(--track)]">
                <div className="h-full bg-[var(--accent)]" style={{ width: `${Math.min(100, ((row?.[key] ?? 0) / GOALS[key]) * 100)}%` }} />
              </div>
            </div>
          ))}
        </Glass>

        <HealthExplorer byDay={byDay} today={today.data?.day ?? day} day={day} onPick={setPicked} />

        <Assistant />
      </div>

      <Glass as="aside" aria-labelledby="h-form" className="flex min-w-0 flex-[1_1_320px] flex-col gap-3.5 p-6">
        <h2 id="h-form" className="m-0 text-xl font-bold">
          บันทึกของวัน
        </h2>
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          วันที่
          <input type="date" className="field num" value={day} max={today.data?.day} onChange={(e) => e.target.value && setPicked(e.target.value)} />
        </label>

        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) void upload(file)
          }}
        />
        <Button loading={reading} onClick={() => fileRef.current?.click()}>
          อัปโหลดรูปรายงานสุขภาพ
        </Button>
        <p className="m-0 text-[13px] text-[var(--ink-soft)]">ภาพจะถูกส่งให้ Anthropic เพื่ออ่านตัวเลข แอปนี้ไม่เก็บภาพไว้ ควรตัดส่วนที่มีชื่อหรือข้อมูลส่วนตัวออกก่อน</p>

        <form onSubmit={submit} className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-2.5">
            {FIELDS.map((f) => (
              <label key={f.key} className="flex flex-col justify-between gap-1 text-[13px] text-[var(--ink-soft)]">
                {f.label}
                <input
                  className="field num"
                  style={{ minWidth: 0 }}
                  type="number"
                  inputMode="numeric"
                  min={HEALTH_RANGES[f.key][0]}
                  max={HEALTH_RANGES[f.key][1]}
                  value={form[f.key]}
                  onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                />
              </label>
            ))}
          </div>
          <label className="flex flex-col gap-1 text-[13px] text-[var(--ink-soft)]">
            โน้ต (ไม่ส่งให้ Stella)
            <textarea className="field" rows={3} maxLength={1000} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
          </label>
          <Button type="submit" loading={save.isPending} disabled={reading}>
            บันทึก
          </Button>
          {notice && (
            <p role={notice.error ? 'alert' : 'status'} className="m-0 text-sm font-semibold" style={{ color: notice.error ? 'var(--danger)' : 'var(--ink)' }}>
              {notice.text}
            </p>
          )}
        </form>
      </Glass>
    </div>
  )
}
