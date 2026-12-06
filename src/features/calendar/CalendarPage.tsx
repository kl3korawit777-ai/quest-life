import { useState } from 'react'
import { Glass, Icon, Segmented, Button, Skeleton, QueryError } from '../../components/ui'
import { formatDayLong, formatMonthYear, formatNumber } from '../../lib/format'
import { useToday } from '../today/useToday'
import { TaskDialog } from '../today/TaskDialog'
import { hoursText, useMonth, type MonthDay } from './useMonth'

const WEEKDAYS = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส']
const WEEKDAYS_LONG = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์']
const VIEWS = [
  { value: 'month', label: 'เดือน' },
  { value: 'week', label: 'สัปดาห์' },
] as const

/** วันในสัปดาห์ของ 'YYYY-MM-DD' (0 = อาทิตย์) — คำนวณเฉพาะตำแหน่งในตาราง ไม่ใช่ตรรกะ "วันนี้" */
function dowOf(ymd: string): number {
  const [y, m, d] = ymd.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay()
}

function ClockHint({ day }: { day: MonthDay }) {
  return <>{hoursText(day.minutes_logged)} ชม.</>
}

export function CalendarPage() {
  const today = useToday()
  const todayYmd = today.data?.day
  const [ym, setYm] = useState<{ y: number; m: number } | null>(null)
  const [pickedDate, setPickedDate] = useState<string | null>(null)
  const [view, setView] = useState<'month' | 'week'>('month')
  const [formOpen, setFormOpen] = useState(false)

  // ค่าเริ่มต้น: เดือนของ "วันนี้" ตามที่เซิร์ฟเวอร์บอก
  const base = todayYmd ? todayYmd.split('-').map(Number) : null
  const year = ym?.y ?? base?.[0] ?? 0
  const month = ym?.m ?? base?.[1] ?? 0
  const ready = year > 0
  const monthQ = useMonth(year || 2000, month || 1)
  const days = ready ? (monthQ.data ?? []) : []

  const selected = pickedDate && days.some((d) => d.date === pickedDate)
    ? pickedDate
    : todayYmd && days.some((d) => d.date === todayYmd)
      ? todayYmd
      : days[0]?.date
  const sel = days.find((d) => d.date === selected)

  function shift(delta: number) {
    const idx = year * 12 + (month - 1) + delta
    setYm({ y: Math.floor(idx / 12), m: (idx % 12) + 1 })
    setPickedDate(null)
  }

  const lead = days[0] ? dowOf(days[0].date) : 0
  const isFuture = (d: string) => !!todayYmd && d > todayYmd
  const note = !selected || !todayYmd ? '' : selected === todayYmd ? 'วันนี้' : selected < todayYmd ? 'ผ่านมาแล้ว' : 'วันข้างหน้า'

  // สัปดาห์ของวันที่เลือก (เฉพาะวันที่อยู่ในเดือนที่โหลดมา)
  const weekStartIdx = sel ? days.indexOf(sel) - dowOf(sel.date) : 0
  const week = Array.from({ length: 7 }, (_, k) => days[weekStartIdx + k])

  function border(d: string) {
    if (d === selected) return '2px solid var(--accent)'
    if (d === todayYmd) return '2px solid rgba(233,162,59,0.9)'
    return '1px solid var(--edge)'
  }

  return (
    <>
      <div className="flex flex-wrap gap-5">
        <Glass as="section" aria-labelledby="cal-h" className="flex min-w-0 flex-[999_1_520px] flex-col gap-4 p-[22px]">
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" aria-label="เดือนก่อนหน้า" onClick={() => shift(-1)} className="press grid h-11 w-11 place-items-center rounded-[14px] border border-[var(--line)] bg-[var(--surface)] text-[var(--ink)]">
              <Icon name="chevron-left" size={18} />
            </button>
            <h1 id="cal-h" className="m-0 min-w-[160px] text-center text-[32px] font-bold">
              {ready ? formatMonthYear(year, month) : ' '}
            </h1>
            <button type="button" aria-label="เดือนถัดไป" onClick={() => shift(1)} className="press grid h-11 w-11 place-items-center rounded-[14px] border border-[var(--line)] bg-[var(--surface)] text-[var(--ink)]">
              <Icon name="chevron-right" size={18} />
            </button>
            <div className="ml-auto w-[220px]">
              <Segmented options={VIEWS} value={view} onChange={setView} aria-label="มุมมอง" />
            </div>
          </div>

          {monthQ.isError ? <QueryError message="โหลดปฏิทินไม่สำเร็จ" onRetry={() => void monthQ.refetch()} /> : null}
          {monthQ.isPending || today.isPending ? <Skeleton rows={4} /> : null}

          {view === 'month' ? (
            <>
              <div className="grid grid-cols-7 gap-1.5">
                {WEEKDAYS.map((w) => (
                  <div key={w} className="py-1 text-center text-[13px] font-semibold text-[var(--ink-soft)]">
                    {w}
                  </div>
                ))}
                {Array.from({ length: lead }, (_, i) => (
                  <div key={`b${i}`} aria-hidden="true" />
                ))}
                {days.map((d) => {
                  const dots = d.items.slice(0, 4)
                  const showBar = !isFuture(d.date) && d.quests_total > 0
                  const label =
                    formatDayLong(d.date) +
                    (!isFuture(d.date) && d.quests_total > 0 ? ` เควสครบ ${d.quests_completed} จาก ${d.quests_total}` : '') +
                    (d.items.filter((i) => i.kind === 'task').length ? ` มีงาน ${d.items.filter((i) => i.kind === 'task').length} งาน` : '')
                  return (
                    <button
                      key={d.date}
                      type="button"
                      aria-label={label}
                      aria-pressed={d.date === selected}
                      onClick={() => setPickedDate(d.date)}
                      className="press relative flex min-h-[84px] flex-col items-start gap-1.5 overflow-hidden rounded-[16px] p-2 text-left text-[var(--ink)]"
                      style={{ border: border(d.date), background: d.date === selected ? 'var(--surface-strong)' : 'var(--surface-soft)' }}
                    >
                      <span className="num text-base" style={{ fontWeight: d.date === todayYmd ? 700 : 500 }}>
                        {Number(d.date.slice(8))}
                      </span>
                      <span className="flex flex-wrap gap-1">
                        {dots.map((it, i) => (
                          <span key={i} aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: it.color }} />
                        ))}
                      </span>
                      {showBar ? (
                        <span aria-hidden="true" className="absolute bottom-2 left-2 right-2 h-1 overflow-hidden rounded-full bg-[var(--track)]">
                          <span className="block h-full rounded-full bg-[#E9A23B]" style={{ width: `${(d.quests_completed / d.quests_total) * 100}%` }} />
                        </span>
                      ) : null}
                    </button>
                  )
                })}
              </div>
              <div className="flex flex-wrap gap-[18px] text-[13px] text-[var(--ink-soft)]">
                <span className="inline-flex items-center gap-1.5">
                  <span aria-hidden="true" className="h-1 w-[22px] rounded-full bg-[#E9A23B]" />
                  เควสที่ทำครบในวันนั้น
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[var(--timer)]" />
                  งานที่ครบกำหนด (สีตามหมวด)
                </span>
              </div>
            </>
          ) : (
            <div className="grid grid-cols-7 gap-2 overflow-x-auto">
              {week.map((d, k) =>
                d ? (
                  <button
                    key={d.date}
                    type="button"
                    aria-label={formatDayLong(d.date)}
                    aria-pressed={d.date === selected}
                    onClick={() => setPickedDate(d.date)}
                    className="press flex min-h-[360px] min-w-[96px] flex-col gap-2 rounded-[18px] px-2.5 py-3 text-left text-[var(--ink)]"
                    style={{ border: border(d.date), background: d.date === selected ? 'var(--surface-strong)' : 'var(--surface-soft)' }}
                  >
                    <span className="text-[13px] text-[var(--ink-soft)]">{WEEKDAYS_LONG[k]}</span>
                    <span className="num text-2xl font-bold leading-none">{Number(d.date.slice(8))}</span>
                    {d.items.slice(0, 5).map((it, i) => (
                      <span key={i} className="block rounded-[10px] bg-[var(--surface)] px-2 py-1.5 text-[13px] leading-[1.35]" style={{ borderLeft: `3px solid ${it.color}` }}>
                        {it.title}
                      </span>
                    ))}
                    <span className="num mt-auto text-[13px] text-[var(--ink-soft)]">{!isFuture(d.date) ? <ClockHint day={d} /> : ''}</span>
                  </button>
                ) : (
                  <div key={`w${k}`} aria-hidden="true" />
                ),
              )}
            </div>
          )}
        </Glass>

        <Glass as="aside" aria-labelledby="day-h" className="flex min-w-0 flex-[1_1_300px] flex-col gap-4 p-6">
          <div>
            <p className="m-0 mb-0.5 text-sm text-[var(--ink-soft)]">{note}</p>
            <h2 id="day-h" className="m-0 text-2xl font-bold">
              {selected ? formatDayLong(selected) : ' '}
            </h2>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {[
              { v: sel && !isFuture(sel.date) ? `${sel.quests_completed}/${sel.quests_total}` : '–', l: 'เควสครบ' },
              { v: sel && !isFuture(sel.date) ? hoursText(sel.minutes_logged) : '–', l: 'ชั่วโมง' },
              { v: sel && !isFuture(sel.date) ? `${sel.coins_earned > 0 ? '+' : ''}${formatNumber(sel.coins_earned)}` : '–', l: 'Coins' },
            ].map((s) => (
              <Glass key={s.l} pane radius={16} className="flex flex-col gap-0.5 p-3">
                <span className="num text-2xl font-bold">{s.v}</span>
                <span className="text-[13px] text-[var(--ink-soft)]">{s.l}</span>
              </Glass>
            ))}
          </div>
          <div className="flex flex-col gap-2">
            <h3 className="m-0 text-base font-bold">งานและเควสของวันนี้</h3>
            {(sel?.items ?? []).map((it, i) => (
              <div key={i} className="flex min-h-10 items-center gap-2.5">
                <span aria-hidden="true" className="h-2.5 w-2.5 flex-none rounded-full" style={{ background: it.color }} />
                <span className="min-w-0 flex-1 text-[15px]" style={{ textDecoration: it.done ? 'line-through' : 'none' }}>
                  {it.title}
                </span>
                <span className="text-[13px] whitespace-nowrap text-[var(--ink-soft)]">{it.kind === 'task' ? 'งาน' : 'เควส'}</span>
              </div>
            ))}
            {sel && sel.items.length === 0 ? (
              <p className="m-0 text-[15px] text-[var(--ink-soft)]">ยังไม่มีงานในวันนี้ กดเพิ่มงานด้านล่างเพื่อวางแผนล่วงหน้า</p>
            ) : null}
          </div>
          <Button disabled={!selected} onClick={() => setFormOpen(true)} className="h-12 rounded-[16px] text-base">
            <Icon name="plus" size={16} />
            เพิ่มงานในวันนี้
          </Button>
        </Glass>
      </div>
      <TaskDialog open={formOpen} task={null} defaultDueDate={selected} onClose={() => setFormOpen(false)} />
    </>
  )
}
