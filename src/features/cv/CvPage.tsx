import { useState } from 'react'
import { Button, Glass, QueryError, Segmented, Skeleton } from '../../components/ui'
import { formatNumber } from '../../lib/format'
import { useToday } from '../today/useToday'
import { AreaTile } from './AreaIcon'
import { AreasTab } from './AreasTab'
import { Dashboard } from './Dashboard'
import { EntryDialog, type EntryTarget } from './EntryDialog'
import { Timeline } from './Timeline'
import { areaColor } from './types'
import { useCvAreas, useCvEntries } from './useCv'
import { getWeekStart } from './weeks'

type Tab = 'timeline' | 'dashboard' | 'areas'
const TABS = [
  { value: 'timeline', label: 'ไทม์ไลน์' },
  { value: 'dashboard', label: 'แดชบอร์ด' },
  { value: 'areas', label: 'ด้าน' },
] as const

const Header = () => (
  <div className="px-1.5 pt-2">
    <h1 className="m-0 text-4xl font-bold tracking-tight">CV</h1>
    <p className="m-0 text-[15px] text-[var(--ink-soft)]">บันทึกชีวิตรายสัปดาห์ ทุกด้านในที่เดียว</p>
  </div>
)

export function CvPage() {
  const areasQ = useCvAreas()
  const entriesQ = useCvEntries()
  const today = useToday()
  const [tab, setTab] = useState<Tab>('timeline')
  const [filter, setFilter] = useState<Set<string>>(new Set())
  const [dlg, setDlg] = useState<EntryTarget | null>(null)
  const [dlgKey, setDlgKey] = useState(0)
  const [jumpTo, setJumpTo] = useState<{ week: string; n: number } | null>(null)

  if (areasQ.isError || entriesQ.isError || today.isError)
    return (
      <>
        <Header />
        <Glass as="section" className="p-6">
          <QueryError
            message="โหลดข้อมูล CV ไม่สำเร็จ"
            onRetry={() => {
              void areasQ.refetch()
              void entriesQ.refetch()
              void today.refetch()
            }}
          />
        </Glass>
      </>
    )
  if (!areasQ.data || !entriesQ.data || !today.data)
    return (
      <>
        <Header />
        <Glass as="section" className="p-6">
          <Skeleton rows={4} />
        </Glass>
      </>
    )

  const areas = areasQ.data
  const shown = areas.filter((a) => !a.hidden)
  const shownIds = new Set(shown.map((a) => a.id))
  const entries = entriesQ.data.filter((e) => shownIds.has(e.area_id))
  const currentWeek = getWeekStart(today.data.day)
  const activeFilter = new Set([...filter].filter((id) => shownIds.has(id)))
  const toggle = (id: string) =>
    setFilter((f) => {
      const n = new Set(f)
      if (!n.delete(id)) n.add(id)
      return n
    })
  const open = (t: EntryTarget) => {
    setDlgKey((k) => k + 1)
    setDlg(t)
  }

  if (!areas.length && tab !== 'areas')
    return (
      <>
        <Header />
        <Glass as="section" className="flex flex-col gap-3 p-6">
          <p className="m-0 text-[15px] text-[var(--ink-soft)]">ยังไม่มีด้านที่บันทึก เริ่มจากเพิ่มด้านในแท็บ “ด้าน” (มีด้านตัวอย่างให้เพิ่มทีเดียว 7 ด้าน)</p>
          <div>
            <Button onClick={() => setTab('areas')}>ไปเพิ่มด้าน</Button>
          </div>
        </Glass>
      </>
    )

  return (
    <>
      <Header />
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-[280px] flex-[1_1_320px]">
          <Segmented options={TABS} value={tab} onChange={setTab} aria-label="หน้า CV" />
        </div>
        {shown.length > 0 && <Button onClick={() => open({ week: currentWeek, areaId: activeFilter.size === 1 ? [...activeFilter][0] : undefined })}>เพิ่มบันทึก</Button>}
      </div>

      {tab !== 'areas' && shown.length > 0 && (
        <section aria-label="เลือกดูตามด้าน" className="flex flex-wrap items-center gap-2">
          {shown.map((a) => {
            const on = activeFilter.has(a.id)
            return (
              <button
                key={a.id}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(a.id)}
                className="press flex min-h-[44px] items-center gap-2 rounded-[14px] border px-3 text-[15px] text-[var(--ink)]"
                style={{ borderColor: on ? areaColor(a.color) : 'var(--line)', background: on ? `${areaColor(a.color)}22` : 'var(--surface-soft)' }}
              >
                <AreaTile icon={a.icon_key} color={a.color} size={24} />
                {a.name}
                <span className="num text-sm text-[var(--ink-soft)]">{formatNumber(entries.filter((e) => e.area_id === a.id).length)}</span>
              </button>
            )
          })}
          {activeFilter.size > 0 && (
            <Button variant="secondary" onClick={() => setFilter(new Set())}>
              ดูทุกด้าน
            </Button>
          )}
        </section>
      )}

      {tab === 'timeline' && <Timeline areas={shown} entries={entries} filter={activeFilter} currentWeek={currentWeek} jumpTo={jumpTo} onNew={open} onClearFilter={() => setFilter(new Set())} />}
      {tab === 'dashboard' && (
        <Dashboard
          allAreas={shown}
          areas={shown.filter((a) => !activeFilter.size || activeFilter.has(a.id))}
          entries={entries}
          currentWeek={currentWeek}
          onNew={open}
          onOpenCell={(areaId, w) => {
            if (w.startsWith('new:')) return open({ areaId, week: w.slice(4) })
            setFilter(new Set([areaId]))
            setTab('timeline')
            setJumpTo({ week: w, n: Date.now() })
          }}
        />
      )}
      {tab === 'areas' && <AreasTab areas={areas} entries={entriesQ.data} />}

      <EntryDialog key={dlgKey} target={dlg} areas={shown} today={today.data.day} onClose={() => setDlg(null)} />
    </>
  )
}
