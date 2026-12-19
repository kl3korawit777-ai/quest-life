import { useMemo, useState } from 'react'
import { Button, Glass, Segmented } from '../../components/ui'
import { formatNumber } from '../../lib/format'
import { AreaTile } from './AreaIcon'
import type { EntryTarget } from './EntryDialog'
import { countByAreaWeek, spanWeeks, summarizeArea, type MetricSummary, type Span } from './stats'
import type { CvArea, CvEntry } from './types'
import { AGG_SHORT, areaColor } from './types'
import { addDays, dateText, rangeText, shortText } from './weeks'

const SPANS = [
  { value: '12', label: '12 สัปดาห์' },
  { value: '26', label: '26 สัปดาห์' },
  { value: '52', label: '52 สัปดาห์' },
  { value: 'all', label: 'ทั้งหมด' },
] as const

interface Props {
  allAreas: CvArea[]
  areas: CvArea[]
  entries: CvEntry[]
  currentWeek: string
  onNew: (t: EntryTarget) => void
  /** week ขึ้นต้นด้วย "new:" = ช่องว่าง (เปิดแผงเพิ่มบันทึก) */
  onOpenCell: (areaId: string, week: string) => void
}

const rounded = (n: number) => formatNumber(Math.round(n * 100) / 100)

/** กราฟแท่ง (รวม) หรือเส้น (ล่าสุด/เฉลี่ย) ต่อสัปดาห์; ชี้สัปดาห์ใดทุกกราฟแสดงค่าของสัปดาห์นั้น */
function Plot({ s, weeks, color, hover, setHover }: { s: MetricSummary; weeks: string[]; color: string; hover: number | null; setHover: (i: number | null) => void }) {
  const W = 400
  const H = 116
  const L = 46
  const R = 8
  const T = 10
  const B = 24
  const bars = s.m.agg === 'sum'
  const v = s.series.filter((x): x is number => x !== null)
  let lo = Math.min(...v)
  let hi = Math.max(...v)
  if (bars) {
    lo = Math.min(0, lo)
    hi = Math.max(0, hi)
  }
  if (lo === hi) {
    if (bars) hi = 1
    else {
      const d = Math.abs(lo) * 0.1 || 1
      lo -= d
      hi += d
    }
  }
  const n = weeks.length
  const step = (W - L - R) / n
  const x = (i: number) => L + step * (i + 0.5)
  const y = (z: number) => T + ((hi - z) / (hi - lo)) * (H - T - B)
  const cf = new Intl.NumberFormat('th-TH', { notation: 'compact', maximumFractionDigits: 1 })
  const pts = s.series.map((z, i) => (z === null ? null : ([x(i), y(z)] as const))).filter((p): p is readonly [number, number] => p !== null)
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`กราฟ${s.m.label}รายสัปดาห์ ดูตัวเลขได้ในตารางด้านล่าง`}
      className="block h-[116px] w-full cursor-crosshair touch-pan-y"
      onPointerMove={(ev) => {
        const r = ev.currentTarget.getBoundingClientRect()
        const px = ((ev.clientX - r.left) / r.width) * W
        setHover(Math.max(0, Math.min(n - 1, Math.floor((px - L) / step))))
      }}
      onPointerLeave={() => setHover(null)}
    >
      {[lo, hi].map((t) => (
        <g key={t}>
          <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="var(--line)" />
          <text x={L - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--ink-soft)">
            {cf.format(t)}
          </text>
        </g>
      ))}
      {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} stroke="var(--accent)" />}
      {bars ? (
        s.series.map((z, i) => {
          if (!z) return null
          const w = Math.max(1, Math.min(22, step - 2))
          return (
            <rect key={i} x={x(i) - w / 2} y={Math.min(y(z), y(0))} width={w} height={Math.max(1, Math.abs(y(z) - y(0)))} rx={Math.min(3, w / 2)} fill={color} opacity={hover === null || hover === i ? 1 : 0.35} />
          )
        })
      ) : (
        <>
          <polyline fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" points={pts.map((p) => p.join(',')).join(' ')} />
          {pts.length <= 26 && pts.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r="4" fill={color} stroke="var(--dialog-bg)" strokeWidth="2" />)}
        </>
      )}
      <text x={L} y={H - 5} fontSize="11" fill="var(--ink-soft)">
        {shortText(weeks[0])}
      </text>
      {n > 1 && (
        <text x={W - R} y={H - 5} textAnchor="end" fontSize="11" fill="var(--ink-soft)">
          {shortText(weeks[n - 1])}
        </text>
      )}
    </svg>
  )
}

function HeatRow({ area, weeks, cnt, onCell, onHover, hover }: { area: CvArea; weeks: string[]; cnt: Map<string, number>; onCell: (a: string, w: string) => void; onHover: (i: number | null) => void; hover: number | null }) {
  const c = areaColor(area.color)
  return (
    <>
      <span className="sticky left-0 z-[1] max-w-[200px] truncate bg-[var(--dialog-bg)] pr-3 text-sm leading-[26px]" title={area.name}>
        {area.name}
      </span>
      {weeks.map((w, i) => {
        const n = cnt.get(`${area.id}|${w}`) ?? 0
        const label = `${area.name} ${rangeText(w)}: ${n ? `${n} บันทึก` : 'ไม่มีบันทึก'}`
        return (
          <button
            key={w}
            type="button"
            aria-label={label}
            title={label}
            onClick={() => onCell(area.id, n ? w : `new:${w}`)}
            onPointerEnter={() => onHover(i)}
            onFocus={() => onHover(i)}
            className="h-[26px] rounded-md border-0 p-0"
            style={{ background: n ? `color-mix(in srgb, ${c} ${[0, 48, 74, 100][Math.min(n, 3)]}%, var(--surface))` : 'var(--track)', outline: hover === i ? '1px solid var(--accent)' : undefined }}
          />
        )
      })}
    </>
  )
}

export function Dashboard({ allAreas, areas, entries, currentWeek, onNew, onOpenCell }: Props) {
  const [span, setSpan] = useState<Span>('12')
  const [hover, setHover] = useState<number | null>(null)
  const first = useMemo(() => entries.reduce((m, e) => (e.week_start < m ? e.week_start : m), currentWeek), [entries, currentWeek])
  const last = useMemo(() => entries.reduce((m, e) => (e.week_start > m ? e.week_start : m), currentWeek), [entries, currentWeek])
  const weeks = useMemo(() => spanWeeks(span, last, first), [span, last, first])
  const cnt = useMemo(() => countByAreaWeek(entries), [entries])
  const todo = allAreas.filter((a) => !cnt.has(`${a.id}|${currentWeek}`))

  if (!allAreas.length)
    return (
      <Glass as="section" className="p-6">
        <p className="m-0 text-[15px] text-[var(--ink-soft)]">ไม่มีด้านที่แสดงอยู่ เพิ่มหรือเปิดแสดงได้ในแท็บ “ด้าน”</p>
      </Glass>
    )

  const when = hover === null ? `${dateText(weeks[0])} ถึง ${dateText(addDays(weeks[weeks.length - 1], 6))}` : `สัปดาห์ ${rangeText(weeks[hover])}`

  return (
    <div className="flex flex-col gap-5">
      <Glass as="section" className="flex flex-col gap-3 p-6" aria-labelledby="cv-now-h">
        <h2 id="cv-now-h" className="m-0 text-xl font-bold">
          สัปดาห์นี้บันทึกแล้ว {formatNumber(allAreas.length - todo.length)} จาก {formatNumber(allAreas.length)} ด้าน
        </h2>
        {todo.length ? (
          <div className="flex flex-wrap gap-2">
            {todo.map((a) => (
              <Button key={a.id} variant="secondary" aria-label={`เพิ่มบันทึก ${a.name}`} onClick={() => onNew({ areaId: a.id, week: currentWeek })}>
                <AreaTile icon={a.icon_key} color={a.color} size={24} />
                {a.name}
              </Button>
            ))}
          </div>
        ) : (
          <p className="m-0 text-[var(--ink-soft)]">ครบทุกด้านแล้ว</p>
        )}
      </Glass>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="m-0 text-[15px] text-[var(--ink-soft)]" role="status">
          {when}
        </p>
        <div className="w-full sm:w-[420px]">
          <Segmented options={SPANS} value={span} onChange={setSpan} aria-label="ช่วงเวลา" />
        </div>
      </div>

      <Glass as="section" className="p-6" aria-labelledby="cv-heat-h">
        <h2 id="cv-heat-h" className="m-0 text-xl font-bold">
          ความสม่ำเสมอ
        </h2>
        <div className="mt-3 overflow-x-auto pb-2">
          <div className="grid items-center gap-[3px]" style={{ gridTemplateColumns: `max-content repeat(${weeks.length}, minmax(14px, 1fr))` }} onPointerLeave={() => setHover(null)}>
            {areas.map((a) => (
              <HeatRow key={a.id} area={a} weeks={weeks} cnt={cnt} onCell={onOpenCell} onHover={setHover} hover={hover} />
            ))}
          </div>
        </div>
        <p className="mb-0 mt-3 text-sm text-[var(--ink-soft)]">สีเข้มขึ้น = บันทึกมากขึ้นในสัปดาห์นั้น (1, 2, 3 ขึ้นไป) · กดช่องว่างเพื่อเพิ่มบันทึก กดช่องสีเพื่อไปดูในไทม์ไลน์</p>
      </Glass>

      <div className="columns-1 gap-5 lg:columns-2 [&>*]:mb-5 [&>*]:break-inside-avoid">
        {areas.map((a) => {
          const s = summarizeArea(a, entries, weeks, currentWeek)
          const data = s.metrics.filter((x) => x.total !== null)
          return (
            <Glass as="article" key={a.id} className="flex flex-col gap-3 p-6" aria-label={a.name}>
              <header className="flex items-center gap-3">
                <AreaTile icon={a.icon_key} color={a.color} />
                <div className="min-w-0 flex-1">
                  <h3 className="m-0 break-words text-lg font-semibold">{a.name}</h3>
                  <p className="m-0 text-sm text-[var(--ink-soft)]">
                    {s.count ? `${formatNumber(s.count)} บันทึกใน ${formatNumber(s.weeks)} สัปดาห์` : 'ไม่มีบันทึกในช่วงนี้'}
                    {s.streak > 1 ? `, ต่อเนื่อง ${formatNumber(s.streak)} สัปดาห์` : ''}
                  </p>
                </div>
                <Button variant="secondary" aria-label={`เพิ่มบันทึก ${a.name}`} onClick={() => onNew({ areaId: a.id, week: currentWeek })}>
                  เพิ่ม
                </Button>
              </header>
              {a.goal && (
                <p className="m-0 text-[15px]">
                  <span className="text-[var(--ink-soft)]">เป้าหมาย</span> {a.goal}
                </p>
              )}
              {data.map((x) => {
                const v = hover === null ? x.total : x.series[hover]
                return (
                  <div key={x.m.id}>
                    <p className="m-0 truncate text-[15px] text-[var(--ink-soft)]">
                      {x.m.label} {hover === null ? AGG_SHORT[x.m.agg] : rangeText(weeks[hover])}
                    </p>
                    <p className="num m-0 truncate text-[27px] font-bold leading-snug">
                      {v === null ? (
                        <small className="text-[15px] font-normal text-[var(--ink-soft)]">ไม่มีข้อมูล</small>
                      ) : (
                        <>
                          {rounded(v)} <small className="text-[15px] font-normal text-[var(--ink-soft)]">{x.m.unit}</small>
                        </>
                      )}
                    </p>
                    <Plot s={x} weeks={weeks} color={areaColor(a.color)} hover={hover} setHover={setHover} />
                  </div>
                )
              })}
              {data.length > 0 && (
                <details className="text-sm">
                  <summary className="cursor-pointer py-2 text-[var(--ink-soft)]">ดูเป็นตาราง</summary>
                  <table className="num w-full border-collapse">
                    <thead>
                      <tr>
                        <th className="p-1.5 text-left font-normal text-[var(--ink-soft)]">สัปดาห์</th>
                        {data.map((x) => (
                          <th key={x.m.id} className="p-1.5 text-right font-normal text-[var(--ink-soft)]">
                            {x.m.label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {weeks
                        .map((w, i) => ({ w, i }))
                        .filter(({ i }) => data.some((x) => x.series[i] !== null))
                        .reverse()
                        .map(({ w, i }) => (
                          <tr key={w}>
                            <td className="border-b border-[var(--line)] p-1.5 text-left">{rangeText(w)}</td>
                            {data.map((x) => (
                              <td key={x.m.id} className="border-b border-[var(--line)] p-1.5 text-right">
                                {x.series[i] === null ? '' : rounded(x.series[i] as number)}
                              </td>
                            ))}
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </details>
              )}
              {s.last && (
                <button type="button" onClick={() => onNew({ entry: s.last })} className="press pane w-full rounded-[12px] p-3 text-left text-[var(--ink)]">
                  <span className="block text-sm text-[var(--ink-soft)]">ล่าสุด {rangeText(s.last.week_start)}</span>
                  {s.last.title}
                </button>
              )}
            </Glass>
          )
        })}
      </div>
    </div>
  )
}
