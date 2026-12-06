import { useState } from 'react'
import { Glass, QueryError, Skeleton } from '../../components/ui'
import { formatDateShort, formatDayLong, formatNumber } from '../../lib/format'
import { fmtHours, prevChangeText, useStats, type StatsRange } from './useStats'

const PERIODS: { value: StatsRange; label: string }[] = [
  { value: 'last7', label: '7 วัน' },
  { value: 'last30', label: '30 วัน' },
  { value: 'year', label: 'ปีนี้' },
]
const WD = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส']
const MONTHS_SHORT = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
const SCALE = ['var(--track)', '#BFE3DD', '#86C9BF', '#4FA79D', '#2B7A73']
const LEVELS = ['ไม่ได้ทำเควส', 'ทำเล็กน้อย', 'ทำปานกลาง', 'ทำเยอะ', 'ครบทุกเควส']

function dowOf(ymd: string): number {
  const [y, m, d] = ymd.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay()
}

function EmptyHint() {
  return <p className="m-0 py-6 text-center text-[15px] text-[var(--ink-soft)]">เริ่มทำเควสแล้วสถิติจะขึ้นที่นี่</p>
}

export function StatsPage() {
  const [range, setRange] = useState<StatsRange>('last7')
  const [hover, setHover] = useState<number | null>(null)
  const [heatHover, setHeatHover] = useState<number | null>(null)
  const q = useStats(range)
  const s = q.data

  function pick(r: StatsRange) {
    setRange(r)
    setHover(null)
  }

  const buckets = s?.buckets ?? []
  const max = Math.max(0, ...buckets.map((b) => b.hours))
  const totalHours = s?.totals.hours ?? 0
  const unit = range === 'year' ? 'เดือน' : 'วัน'
  const fullLabel = (b: { date_from: string }) => {
    if (range === 'year') return `${MONTHS_SHORT[Number(b.date_from.slice(5, 7)) - 1]} ${Number(b.date_from.slice(0, 4)) + 543}`
    return formatDayLong(b.date_from)
  }
  const shortLabel = (b: { date_from: string }, i: number) => {
    if (range === 'year') return MONTHS_SHORT[Number(b.date_from.slice(5, 7)) - 1]
    if (range === 'last30') return i % 5 === 4 ? String(Number(b.date_from.slice(8))) : ''
    return `${WD[dowOf(b.date_from)]} ${Number(b.date_from.slice(8))}`
  }
  const hoverText =
    hover !== null && buckets[hover]
      ? `${fullLabel(buckets[hover])} ${fmtHours(buckets[hover].hours)} ชม.`
      : `เฉลี่ย ${fmtHours(buckets.length ? totalHours / buckets.length : 0)} ชม. ต่อ${unit}`

  const rangeText = s
    ? range === 'year'
      ? `มกราคม ถึง ${formatDateShort(s.date_to)}`
      : `${range === 'last7' ? '7' : '30'} วันล่าสุด ถึง ${formatDateShort(s.date_to)}`
    : ' '

  const catTotal = (s?.hours_by_category ?? []).reduce((a, c) => a + c.hours, 0)
  const catMax = Math.max(0, ...(s?.hours_by_category ?? []).map((c) => c.hours))

  const heat = s?.heatmap ?? []
  const lead = heat[0] ? dowOf(heat[0].date) : 0
  const activeDays = heat.filter((h) => h.level > 0).length
  const heatText =
    heatHover !== null && heat[heatHover]
      ? `${formatDayLong(heat[heatHover].date)}: ${LEVELS[heat[heatHover].level]}`
      : 'ชี้ที่ช่องเพื่อดูแต่ละวัน'

  const tiles = [
    { label: 'ชั่วโมงรวม', value: fmtHours(totalHours), note: s ? prevChangeText(s.prev_change_pct, range) : ' ' },
    { label: 'ทำสำเร็จ', value: formatNumber(s?.totals.completions ?? 0), note: 'ครั้ง ทั้งเควสและงาน' },
    { label: 'Coins ที่ได้', value: formatNumber(s?.totals.coins_earned ?? 0), note: 'ไม่รวมที่ใช้แลกไป' },
    { label: 'วันที่ทำเควสครบ', value: formatNumber(s?.totals.perfect_days ?? 0), note: 'ทุกเควสของวันนั้น' },
  ]

  return (
    <>
      <div className="flex flex-wrap items-center gap-3 px-1.5 pt-2">
        <div className="min-w-[240px] flex-[1_1_240px]">
          <h1 className="m-0 text-4xl font-bold tracking-tight">สถิติ</h1>
          <p className="m-0 mt-0.5 text-[15px] text-[var(--ink-soft)]">{rangeText}</p>
        </div>
        <Glass role="group" aria-label="ช่วงเวลา" radius={16} className="flex gap-1 p-1">
          {PERIODS.map((p) => (
            <button
              key={p.value}
              type="button"
              aria-pressed={range === p.value}
              onClick={() => pick(p.value)}
              className="press h-11 rounded-[12px] border-0 px-[18px] text-[15px] font-semibold"
              style={{ color: range === p.value ? 'var(--ink)' : 'var(--ink-soft)', background: range === p.value ? 'var(--surface-strong)' : 'transparent' }}
            >
              {p.label}
            </button>
          ))}
        </Glass>
      </div>

      {q.isError ? (
        <Glass className="p-5">
          <QueryError message="โหลดสถิติไม่สำเร็จ" onRetry={() => void q.refetch()} />
        </Glass>
      ) : null}
      {q.isPending ? <Skeleton rows={4} /> : null}

      <div className="flex flex-wrap gap-3">
        {tiles.map((t) => (
          <Glass key={t.label} radius={22} className="flex min-w-[170px] flex-[1_1_170px] flex-col gap-1 px-5 py-[18px]">
            <span className="text-sm text-[var(--ink-soft)]">{t.label}</span>
            <span className="num text-[40px] leading-[1.1] font-bold tracking-tight">{t.value}</span>
            <span className="text-[13px] text-[var(--ink-soft)]">{t.note}</span>
          </Glass>
        ))}
      </div>

      <div className="flex flex-wrap items-stretch gap-5">
        <Glass as="section" aria-labelledby="h-h" className="flex min-w-0 flex-[999_1_440px] flex-col gap-3 p-[22px]">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="h-h" className="m-0 text-lg font-bold">
              ชั่วโมงที่บันทึก
            </h2>
            <span aria-live="polite" className="num text-sm font-semibold text-[#1F6B66]">
              {max > 0 ? hoverText : ''}
            </span>
          </div>
          {max > 0 ? (
            <>
              <div className="flex h-[200px] items-end border-b border-[var(--line)] pt-2" style={{ gap: range === 'last30' ? 3 : 10 }}>
                {buckets.map((b, i) => (
                  <button
                    key={b.date_from}
                    type="button"
                    aria-label={`${fullLabel(b)} ${fmtHours(b.hours)} ชั่วโมง`}
                    onMouseEnter={() => setHover(i)}
                    onFocus={() => setHover(i)}
                    onBlur={() => setHover(null)}
                    onMouseLeave={() => setHover(null)}
                    className="flex h-full min-w-0 flex-1 cursor-default items-end border-0 bg-transparent p-0"
                  >
                    <span
                      className="block w-full rounded-t-[8px] rounded-b-[3px]"
                      style={{
                        height: `${Math.max(2, (b.hours / max) * 100)}%`,
                        background: hover === i ? '#1F6B66' : i === buckets.length - 1 ? '#E9A23B' : '#52A8A0',
                      }}
                    />
                  </button>
                ))}
              </div>
              <div className="flex" style={{ gap: range === 'last30' ? 3 : 10 }} aria-hidden="true">
                {buckets.map((b, i) => (
                  <span key={b.date_from} className="min-w-0 flex-1 overflow-visible text-center text-xs whitespace-nowrap text-[var(--ink-soft)]">
                    {shortLabel(b, i)}
                  </span>
                ))}
              </div>
            </>
          ) : s ? (
            <EmptyHint />
          ) : null}
        </Glass>

        <Glass as="section" aria-labelledby="c-h" className="flex min-w-0 flex-[1_1_300px] flex-col gap-3.5 p-[22px]">
          <h2 id="c-h" className="m-0 text-lg font-bold">
            แยกตามหมวด
          </h2>
          {s && s.hours_by_category.length === 0 ? <EmptyHint /> : null}
          {(s?.hours_by_category ?? []).map((c) => (
            <div key={c.name} className="flex flex-col gap-1.5">
              <div className="flex items-center gap-2 text-[15px]">
                <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ background: c.color }} />
                <span className="flex-1">{c.name}</span>
                <span className="num font-bold">{fmtHours(c.hours)} ชม.</span>
                <span className="num w-10 text-right text-[13px] text-[var(--ink-soft)]">{catTotal ? Math.round((c.hours / catTotal) * 100) : 0}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-[var(--track)]">
                <div className="h-full rounded-full" style={{ width: `${catMax ? (c.hours / catMax) * 100 : 0}%`, background: c.color }} />
              </div>
            </div>
          ))}
        </Glass>
      </div>

      <div className="flex flex-wrap items-stretch gap-5">
        <Glass as="section" aria-labelledby="hm-h" className="flex min-w-0 flex-[999_1_440px] flex-col gap-3 p-[22px]">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="hm-h" className="m-0 text-lg font-bold">
              ความสม่ำเสมอ 20 สัปดาห์
            </h2>
            <span className="num text-sm font-semibold text-[#1F6B66]">{heatText}</span>
          </div>
          <div
            role="img"
            aria-label={`แผนภาพความสม่ำเสมอ ทำเควสอย่างน้อยหนึ่งอย่าง ${activeDays} วันจาก ${heat.length} วัน`}
            onMouseLeave={() => setHeatHover(null)}
            className="grid gap-1"
            style={{ gridTemplateRows: 'repeat(7, minmax(0, 1fr))', gridAutoFlow: 'column', gridAutoColumns: 'minmax(0, 1fr)' }}
          >
            {Array.from({ length: lead }, (_, i) => (
              <span key={`b${i}`} style={{ aspectRatio: '1' }} />
            ))}
            {heat.map((h, i) => (
              <span
                key={h.date}
                onMouseEnter={() => setHeatHover(i)}
                className="rounded-[4px]"
                style={{ aspectRatio: '1', background: SCALE[h.level], outline: heatHover === i ? '2px solid var(--ink)' : 'none' }}
              />
            ))}
          </div>
          <div className="flex items-center justify-end gap-1.5 text-xs text-[var(--ink-soft)]">
            น้อย
            {SCALE.map((c) => (
              <span key={c} aria-hidden="true" className="h-3.5 w-3.5 rounded-[4px]" style={{ background: c }} />
            ))}
            มาก
          </div>
        </Glass>

        <Glass as="section" aria-labelledby="tq-h" className="flex min-w-0 flex-[1_1_360px] flex-col gap-2 p-[22px]">
          <h2 id="tq-h" className="m-0 mb-1 text-lg font-bold">
            เควสที่ทำมากที่สุด
          </h2>
          {!s ? null : s.top_quests.length === 0 ? (
            <EmptyHint />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="text-left text-[var(--ink-soft)]">
                    <th scope="col" className="px-1 py-1.5 font-semibold">เควส</th>
                    <th scope="col" className="px-1 py-1.5 text-right font-semibold">ครั้ง</th>
                    <th scope="col" className="px-1 py-1.5 text-right font-semibold">ชั่วโมง</th>
                    <th scope="col" className="px-1 py-1.5 text-right font-semibold">Coins</th>
                  </tr>
                </thead>
                <tbody>
                  {(s?.top_quests ?? []).map((r) => (
                    <tr key={r.name} className="border-t border-[var(--line-soft)]">
                      <td className="px-1 py-2.5">
                        <span className="inline-flex items-center gap-2">
                          <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: r.color }} />
                          {r.name}
                        </span>
                      </td>
                      <td className="num px-1 py-2.5 text-right font-semibold">{formatNumber(r.completions)}</td>
                      <td className="num px-1 py-2.5 text-right">{r.hours > 0 ? fmtHours(r.hours) : '–'}</td>
                      <td className="num px-1 py-2.5 text-right">{formatNumber(r.coins)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Glass>
      </div>
    </>
  )
}
