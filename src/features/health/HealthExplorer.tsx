import { useState } from 'react'
import { Button, Glass, Segmented } from '../../components/ui'
import { formatDateShort, formatNumber } from '../../lib/format'
import { addDays, GOALS, healthScore, periodStats } from './logic'
import type { HealthLog } from './useHealth'

interface Metric {
  key: string
  label: string
  color: string
  value: (row: HealthLog) => number | null
  format: (n: number) => string
  /** เป้าที่วาดเป็นเส้น และเกณฑ์นับ "วันที่ถึงเป้า" */
  goal?: { line: number; met: (n: number) => boolean; label: string }
}

const hm = (n: number) => `${Math.floor(n / 60)} ชม. ${n % 60} นาที`
const unit = (u: string) => (n: number) => `${formatNumber(n)} ${u}`
const atLeast = (line: number, label: string) => ({ line, label, met: (n: number) => n >= line })

const METRICS: Metric[] = [
  { key: 'score', label: 'คะแนน', color: '#24726D', value: healthScore, format: unit('คะแนน') },
  { key: 'steps', label: 'ก้าว', color: '#2E8C86', value: (r) => r.steps, format: unit('ก้าว'), goal: atLeast(GOALS.steps, `${formatNumber(GOALS.steps)} ก้าว`) },
  { key: 'calories', label: 'แคลอรี่', color: '#C7832A', value: (r) => r.calories, format: unit('กิโลแคลอรี'), goal: atLeast(GOALS.calories, `${GOALS.calories} กิโลแคลอรี`) },
  { key: 'exercise_minutes', label: 'ออกกำลังกาย', color: '#5B6FD1', value: (r) => r.exercise_minutes, format: unit('นาที'), goal: atLeast(GOALS.exercise_minutes, `${GOALS.exercise_minutes} นาที`) },
  { key: 'sleep_minutes', label: 'การนอน', color: '#7A63C4', value: (r) => r.sleep_minutes, format: hm, goal: { line: 420, label: '7–9 ชม.', met: (n) => n >= 420 && n <= 540 } },
  { key: 'heart_rate', label: 'หัวใจ', color: '#C25D78', value: (r) => r.heart_rate, format: unit('BPM') },
  { key: 'stress', label: 'ความเครียด', color: '#D08A2E', value: (r) => r.stress, format: (n) => `${n}` },
  { key: 'water', label: 'น้ำ', color: '#4256B8', value: (r) => r.water, format: unit('แก้ว') },
  { key: 'energy', label: 'พลังงาน', color: '#9A6A12', value: (r) => r.energy, format: (n) => `${n} จาก 5` },
]

const RANGES = [
  { value: '7', label: '7 วัน' },
  { value: '14', label: '14 วัน' },
  { value: '30', label: '30 วัน' },
] as const

/** "สูงกว่าค่าเฉลี่ย 2 ชม." */
function compare(value: number, avg: number, format: (n: number) => string) {
  const d = value - avg
  return d === 0 ? 'เท่าค่าเฉลี่ย' : `${d > 0 ? 'สูงกว่า' : 'ต่ำกว่า'}ค่าเฉลี่ย ${format(Math.abs(d))}`
}

export function HealthExplorer({ byDay, today, day, onPick }: { byDay: Map<string, HealthLog>; today: string; day: string; onPick: (day: string) => void }) {
  const [key, setKey] = useState('steps')
  const [range, setRange] = useState<'7' | '14' | '30'>('7')
  const metric = METRICS.find((m) => m.key === key)!
  const n = Number(range)

  // ช่วงนับย้อนจากวันนี้เป็นก้อน ๆ และเป็นก้อนที่มีวันที่เลือกอยู่
  const back = Math.max(0, Math.floor((Date.parse(today) - Date.parse(day)) / 86_400_000 / n))
  const end = addDays(today, -back * n)
  const days = Array.from({ length: n }, (_, i) => addDays(end, i - n + 1))
  const read = (d: string, m: Metric = metric) => {
    const row = byDay.get(d)
    return row ? m.value(row) : null
  }
  const values = days.map((d) => read(d))
  const stats = periodStats(
    values,
    days.map((d) => read(addDays(d, -n))),
    metric.goal?.met,
  )
  const max = Math.max(1, metric.goal?.line ?? 0, ...values.map((v) => v ?? 0))
  const pct = (v: number) => `${(v / max) * 92}%`
  const selected = read(day)
  const labelEvery = n === 30 ? 5 : n === 14 ? 2 : 1

  function move(step: number) {
    const next = addDays(day, step)
    if (next <= today) onPick(next)
  }

  return (
    <Glass as="section" aria-labelledby="h-explore" className="flex flex-col gap-3 p-[22px]">
      <h2 id="h-explore" className="m-0 text-xl font-bold">
        สำรวจข้อมูล
      </h2>

      <div role="group" aria-label="เลือกข้อมูล" className="grid grid-cols-[repeat(auto-fill,minmax(92px,1fr))] gap-2">
        {METRICS.map((m) => {
          const v = read(day, m)
          const on = m.key === key
          return (
            <button
              key={m.key}
              type="button"
              aria-pressed={on}
              onClick={() => setKey(m.key)}
              className="pane press flex min-h-[64px] flex-col items-start justify-center rounded-[14px] px-3 py-2 text-left text-[var(--ink)]"
              style={{ border: `2px solid ${on ? m.color : 'transparent'}` }}
            >
              <span className="flex items-center gap-1.5 text-[13px] text-[var(--ink-soft)]">
                <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: m.color }} />
                {m.label}
              </span>
              <span className="num text-[15px] font-bold">{v == null ? '--' : m.key === 'sleep_minutes' ? `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}` : formatNumber(v)}</span>
            </button>
          )
        })}
      </div>

      <Segmented aria-label="ช่วงเวลา" options={[...RANGES]} value={range} onChange={setRange} />

      <div className="flex items-center justify-between gap-2">
        <Button variant="secondary" className="whitespace-nowrap" onClick={() => onPick(addDays(end, -n))}>
          ก่อนหน้า
        </Button>
        <span className="text-center text-[13px] text-[var(--ink-soft)]">
          {formatDateShort(days[0])} – {formatDateShort(end)}
        </span>
        <Button variant="secondary" className="whitespace-nowrap" disabled={end >= today} onClick={() => onPick(addDays(end, n))}>
          ถัดไป
        </Button>
      </div>

      <div
        role="group"
        aria-label={`กราฟ${metric.label} ${n} วัน กดแท่งเพื่อเลือกวัน`}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') move(-1)
          if (e.key === 'ArrowRight') move(1)
        }}
        className="relative flex h-[200px] items-stretch"
      >
        {days.map((d, i) => {
          const v = values[i]
          return (
            <button
              key={d}
              type="button"
              onClick={() => onPick(d)}
              aria-pressed={d === day}
              aria-label={`${formatDateShort(d)} ${v == null ? 'ไม่มีข้อมูล' : metric.format(v)}`}
              title={`${formatDateShort(d)}: ${v == null ? 'ไม่มีข้อมูล' : metric.format(v)}`}
              className="flex min-w-0 flex-1 cursor-pointer flex-col justify-end rounded-[8px] border-0 px-[1px] pb-0 pt-0 hover:bg-[var(--track)]"
              style={{ background: d === day ? 'var(--track)' : 'transparent' }}
            >
              <span
                className="block w-full rounded-t-[6px]"
                style={{ height: v == null ? '3px' : pct(v), background: v == null ? 'var(--check-ring)' : metric.color, opacity: d === day ? 1 : 0.5, transition: 'height .5s ease, opacity .2s ease' }}
              />
            </button>
          )
        })}
        {metric.goal && <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-[var(--ink-soft)]" style={{ bottom: pct(metric.goal.line) }} />}
        {stats.avg != null && <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 border-t-2" style={{ bottom: pct(stats.avg), borderColor: metric.color }} />}
      </div>
      <div aria-hidden="true" className="num flex text-center text-xs text-[var(--ink-soft)]">
        {days.map((d, i) => (
          <span key={d} className="min-w-0 flex-1 overflow-visible whitespace-nowrap">
            {(n - 1 - i) % labelEvery === 0 ? Number(d.slice(8)) : ''}
          </span>
        ))}
      </div>
      <p className="m-0 text-[13px] text-[var(--ink-soft)]">
        เส้นทึบ: ค่าเฉลี่ย{metric.goal ? ` · เส้นประ: เป้า ${metric.goal.label}` : ''}
      </p>

      <div aria-live="polite" className="pane flex flex-col gap-1 rounded-[14px] p-3">
        <span className="text-[13px] text-[var(--ink-soft)]">{formatDateShort(day)}</span>
        <span className="num text-2xl font-bold">{selected == null ? 'ไม่มีข้อมูล' : metric.format(selected)}</span>
        {selected != null && stats.avg != null && <span className="text-sm">{compare(selected, stats.avg, metric.format)}</span>}
        {selected != null && metric.goal && <span className="text-sm">{metric.goal.met(selected) ? 'ถึงเป้า' : 'ยังไม่ถึงเป้า'}</span>}
      </div>

      <dl className="m-0 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {(
          [
            ['เฉลี่ย', stats.avg == null ? '--' : metric.format(stats.avg)],
            ['สูงสุด', stats.max == null ? '--' : metric.format(stats.max)],
            ['ต่ำสุด', stats.min == null ? '--' : metric.format(stats.min)],
            ['เทียบช่วงก่อน', stats.change == null ? '--' : `${stats.change > 0 ? '+' : ''}${stats.change}%`],
            ['วันที่มีข้อมูล', `${stats.count} จาก ${n} วัน`],
            ...(metric.goal ? [['วันที่ถึงเป้า', `${stats.met} วัน`]] : []),
          ] as string[][]
        ).map(([label, text]) => (
          <div key={label} className="pane rounded-[14px] px-3 py-2">
            <dt className="text-[13px] text-[var(--ink-soft)]">{label}</dt>
            <dd className="num m-0 text-[15px] font-bold">{text}</dd>
          </div>
        ))}
      </dl>
    </Glass>
  )
}
