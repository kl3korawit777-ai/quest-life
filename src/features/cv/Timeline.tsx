import { useEffect, useMemo, useState } from 'react'
import { Button, Glass } from '../../components/ui'
import { formatNumber } from '../../lib/format'
import { AreaTile } from './AreaIcon'
import type { EntryTarget } from './EntryDialog'
import { byNewest } from './stats'
import type { CvArea, CvEntry } from './types'
import { areaColor } from './types'
import { addDays, addWeeks, dateText, isoWeek, monthText, monthsOf, rangeText, shortText, weekDiff } from './weeks'

interface Props {
  areas: CvArea[]
  entries: CvEntry[]
  filter: Set<string>
  currentWeek: string
  jumpTo: { week: string; n: number } | null
  onNew: (t: EntryTarget) => void
  onClearFilter: () => void
}

function valuesText(e: CvEntry, a: CvArea): string[] {
  return a.metrics.filter((m) => Number.isFinite(e.metric_values[m.id])).map((m) => `${m.label} ${formatNumber(e.metric_values[m.id])} ${m.unit}`.trim())
}

export function Timeline({ areas, entries, filter, currentWeek, jumpTo, onNew, onClearFilter }: Props) {
  const [q, setQ] = useState('')
  const [month, setMonth] = useState('')
  const [page, setPage] = useState<number | null>(null)
  const [peek, setPeek] = useState<string | null>(null)
  const areaById = useMemo(() => new Map(areas.map((a) => [a.id, a])), [areas])
  const firstWeek = useMemo(() => entries.reduce((m, e) => (e.week_start < m ? e.week_start : m), currentWeek), [entries, currentWeek])
  const lastWeek = useMemo(() => entries.reduce((m, e) => (e.week_start > m ? e.week_start : m), currentWeek), [entries, currentWeek])
  const months = useMemo(() => [...new Set(entries.flatMap((e) => monthsOf(e.week_start)))].sort().reverse(), [entries])
  const activeMonth = months.includes(month) ? month : ''

  const pages = Math.floor(weekDiff(firstWeek, lastWeek) / 52) + 1
  const curPage = Math.min(pages - 1, page ?? Math.floor(weekDiff(firstWeek, currentWeek) / 52))
  const stripStart = addWeeks(firstWeek, curPage * 52)
  const stripEnd = addWeeks(stripStart, 51)
  const shownAreas = areas.filter((a) => !filter.size || filter.has(a.id))
  const have = useMemo(() => new Set(entries.map((e) => `${e.area_id}|${e.week_start}`)), [entries])
  const peekWeek = peek && peek >= stripStart && peek <= stripEnd ? peek : currentWeek >= stripStart && currentWeek <= stripEnd ? currentWeek : stripStart

  const needle = q.trim().toLowerCase()
  const active = !!(needle || activeMonth || filter.size)
  const matched = useMemo(
    () =>
      entries.filter(
        (e) =>
          (!filter.size || filter.has(e.area_id)) &&
          (!activeMonth || monthsOf(e.week_start).includes(activeMonth)) &&
          (!needle || [e.title, e.note, ...e.tags].join('\n').toLowerCase().includes(needle)),
      ),
    [entries, filter, activeMonth, needle],
  )
  const byWeek = useMemo(() => {
    const m = new Map<string, CvEntry[]>()
    for (const e of matched) m.set(e.week_start, [...(m.get(e.week_start) ?? []), e])
    return m
  }, [matched])

  function jump(w: string) {
    const el = document.getElementById(`w-${w}`)
    if (!el) return onNew({ week: w })
    el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    el.focus({ preventScroll: true })
  }
  useEffect(() => {
    if (jumpTo) window.setTimeout(() => document.getElementById(`w-${jumpTo.week}`)?.scrollIntoView({ block: 'start' }), 50)
  }, [jumpTo])

  const weekBlock = (w: string) => {
    const list = [...(byWeek.get(w) ?? [])].sort((a, b) => areas.findIndex((x) => x.id === a.area_id) - areas.findIndex((x) => x.id === b.area_id) || byNewest(b, a))
    const now = w === currentWeek
    return (
      <section key={w} id={`w-${w}`} tabIndex={-1} aria-label={`สัปดาห์ ${rangeText(w)}`} className="grid scroll-mt-5 grid-cols-[54px_minmax(0,1fr)] gap-x-3.5 pb-8 outline-offset-4 sm:grid-cols-[72px_minmax(0,1fr)] sm:gap-x-5">
        <div className="pane sticky top-5 self-start rounded-[14px] px-1 py-2 text-center" style={now ? { background: 'var(--accent)', color: '#fff' } : undefined} title={`${isoWeek(w).y}-W${String(isoWeek(w).w).padStart(2, '0')}`}>
          <span className="block text-xs">สัปดาห์</span>
          <span className="num text-2xl font-bold">{isoWeek(w).w}</span>
        </div>
        <div className="min-w-0">
          <div className="mb-2 flex min-h-11 items-center justify-between gap-2">
            <h3 className="m-0 text-lg font-semibold">
              {rangeText(w)}
              {now && <span className="ml-2 text-sm font-normal text-[var(--ink-soft)]">สัปดาห์นี้</span>}
            </h3>
            {list.length > 0 && (
              <Button variant="secondary" className="!min-h-[44px]" aria-label={`เพิ่มบันทึกสัปดาห์ ${rangeText(w)}`} onClick={() => onNew({ week: w })}>
                เพิ่ม
              </Button>
            )}
          </div>
          {list.length ? (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,290px),1fr))] gap-2.5">
              {list.map((e) => {
                const a = areaById.get(e.area_id)
                if (!a) return null
                const vs = valuesText(e, a)
                return (
                  <button key={e.id} type="button" onClick={() => onNew({ entry: e })} className="press pane grid grid-cols-[40px_minmax(0,1fr)] items-start gap-3 rounded-[14px] p-3.5 text-left text-[var(--ink)]">
                    <AreaTile icon={a.icon_key} color={a.color} />
                    <span className="min-w-0 break-words">
                      <span className="block text-sm text-[var(--ink-soft)]">{a.name}</span>
                      <b className="block font-semibold">{e.title}</b>
                      {e.note && <span className="line-clamp-4 whitespace-pre-wrap text-[15px] text-[var(--ink-soft)]">{e.note}</span>}
                      {vs.length > 0 && <span className="mt-1 block text-[15px]">{vs.join(' · ')}</span>}
                      {e.tags.length > 0 && <span className="block text-sm text-[var(--ink-soft)]">{e.tags.map((t) => `#${t}`).join(' ')}</span>}
                    </span>
                  </button>
                )
              })}
            </div>
          ) : (
            <button type="button" onClick={() => onNew({ week: w })} className="press min-h-[52px] w-full rounded-[14px] border border-dashed border-[var(--line)] bg-transparent p-3.5 text-left text-[var(--ink-soft)]">
              {now ? 'สัปดาห์นี้ทำอะไรไปบ้าง กดเพื่อเริ่มบันทึก' : 'ยังไม่มีบันทึก กดเพื่อเพิ่ม'}
            </button>
          )}
        </div>
      </section>
    )
  }

  const blocks: React.ReactNode[] = []
  if (active) for (const w of [...byWeek.keys()].sort().reverse()) blocks.push(weekBlock(w))
  else {
    let gap: string[] = []
    const flush = () => {
      if (gap.length > 2) blocks.push(<p key={`g${gap[0]}`} className="m-0 pb-8 pl-[68px] text-sm text-[var(--ink-soft)]">ไม่มีบันทึก {formatNumber(gap.length)} สัปดาห์ ({shortText(gap.at(-1) as string)} ถึง {dateText(addDays(gap[0], 6))})</p>)
      else gap.forEach((w) => blocks.push(weekBlock(w)))
      gap = []
    }
    for (let w = lastWeek; w >= firstWeek; w = addWeeks(w, -1)) {
      if (byWeek.has(w) || w === currentWeek) {
        flush()
        blocks.push(weekBlock(w))
      } else gap.push(w)
    }
    flush()
  }

  const peekEntries = entries.filter((e) => e.week_start === peekWeek && (!filter.size || filter.has(e.area_id)))
  const weeksWithEntries = new Set(entries.filter((e) => !filter.size || filter.has(e.area_id)).map((e) => e.week_start)).size

  return (
    <div className="flex flex-col gap-5">
      <Glass as="section" aria-label="ภาพรวม 52 สัปดาห์" className="p-5">
        <div className="flex min-h-11 items-center justify-between gap-2">
          <p className="m-0">{weeksWithEntries ? `บันทึกแล้ว ${formatNumber(weeksWithEntries)} สัปดาห์` : 'ยังไม่มีบันทึก เริ่มจากสัปดาห์นี้ได้เลย'}</p>
          {pages > 1 && (
            <div className="flex gap-1">
              <Button variant="secondary" disabled={curPage === 0} onClick={() => setPage(curPage - 1)}>ปีก่อน</Button>
              <Button variant="secondary" disabled={curPage >= pages - 1} onClick={() => setPage(curPage + 1)}>ปีถัดไป</Button>
            </div>
          )}
        </div>
        <div
          className="grid h-32 grid-cols-[repeat(52,1fr)]"
          onKeyDown={(ev) => {
            const btns = [...ev.currentTarget.querySelectorAll('button')]
            const i = btns.indexOf(ev.target as HTMLButtonElement)
            const j = ({ ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: 51 } as Record<string, number>)[ev.key]
            if (j === undefined) return
            ev.preventDefault()
            btns[j]?.focus()
          }}
        >
          {Array.from({ length: 52 }, (_, i) => {
            const w = addWeeks(stripStart, i)
            const on = shownAreas.filter((a) => have.has(`${a.id}|${w}`))
            return (
              <button
                key={w}
                type="button"
                tabIndex={w === peekWeek ? 0 : -1}
                aria-label={`${rangeText(w)}: ${on.length ? on.map((a) => a.name).join(', ') : 'ยังไม่มีบันทึก'}`}
                onClick={() => jump(w)}
                onPointerEnter={() => setPeek(w)}
                onFocus={(ev) => ev.currentTarget.matches(':focus-visible') && setPeek(w)}
                className="relative flex items-end rounded border-0 bg-transparent p-0 px-px"
                style={w === peekWeek ? { background: 'var(--surface)' } : undefined}
              >
                <span className="flex w-full flex-col-reverse gap-0.5">
                  {on.length ? on.map((a) => <i key={a.id} className="block rounded-sm" style={{ background: areaColor(a.color), height: `min(11px, calc(90px / ${Math.max(1, shownAreas.length)} - 2px))` }} />) : <i className="block h-2 rounded-sm bg-[var(--line)]" />}
                </span>
                {w === currentWeek && <span aria-hidden="true" className="absolute -bottom-1.5 left-px right-px h-[3px] rounded-sm bg-[var(--accent)]" />}
              </button>
            )
          })}
        </div>
        <div className="flex justify-between pt-3 text-sm text-[var(--ink-soft)]"><span>{dateText(stripStart)}</span><span>{dateText(addDays(stripStart, 363))}</span></div>
        <div className="mt-3 flex min-h-[60px] flex-wrap items-center gap-x-4 gap-y-1 border-t border-[var(--line)] pt-3" role="status" aria-live="off">
          <b className="min-w-[170px] font-semibold">{rangeText(peekWeek)}</b>
          {peekEntries.slice(0, 3).map((e) => (
            <span key={e.id} className="inline-flex max-w-[210px] items-center gap-2 text-[15px]">
              <i className="h-2.5 w-2.5 flex-none rounded-[3px]" style={{ background: areaColor(areaById.get(e.area_id)?.color ?? 'c1') }} />
              <em className="truncate not-italic">{e.title}</em>
            </span>
          ))}
          {peekEntries.length > 3 && <span className="text-[var(--ink-soft)]">และอีก {formatNumber(peekEntries.length - 3)}</span>}
          {!peekEntries.length && <span className="text-[var(--ink-soft)]">ยังไม่มีบันทึก กดที่แท่งเพื่อเปิดสัปดาห์นี้</span>}
        </div>
      </Glass>

      <div className="grid grid-cols-[1fr_170px] gap-2.5">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="cv-q" className="sr-only">ค้นหา</label>
          <input id="cv-q" type="search" className="field" placeholder="ค้นหาหัวข้อ โน้ต หรือแท็ก" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="cv-month" className="sr-only">เดือน</label>
          <select id="cv-month" className="field" value={activeMonth} onChange={(e) => setMonth(e.target.value)}>
            <option value="">ทุกเดือน</option>
            {months.map((m) => <option key={m} value={m}>{monthText(m)}</option>)}
          </select>
        </div>
      </div>

      <div>
        {blocks.length ? blocks : (
          <p className="text-[15px] text-[var(--ink-soft)]">
            ไม่พบบันทึกที่ตรงกับตัวกรอง{' '}
            <Button variant="secondary" onClick={() => { setQ(''); setMonth(''); onClearFilter() }}>ล้างตัวกรอง</Button>
          </p>
        )}
      </div>
    </div>
  )
}
