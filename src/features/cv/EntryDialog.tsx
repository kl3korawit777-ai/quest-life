import { useState } from 'react'
import { Button, Dialog, Field } from '../../components/ui'
import { errorMessage } from '../../lib/api/errors'
import { AreaTile } from './AreaIcon'
import { cvErrorCode, useCvMutations } from './useCv'
import type { CvArea, CvEntry } from './types'
import { areaColor } from './types'
import { getWeekStart, rangeText, validDate } from './weeks'

export interface EntryTarget {
  entry?: CvEntry
  week?: string
  areaId?: string
}

/** แผงเพิ่ม/แก้บันทึก — เปิดใหม่ทุกครั้ง (key ที่ผู้เรียก) เพื่อล้างสถานะ */
export function EntryDialog({ target, areas, today, onClose }: { target: EntryTarget | null; areas: CvArea[]; today: string; onClose: () => void }) {
  return (
    <Dialog open={target !== null} title={target?.entry ? 'แก้ไขบันทึก' : 'เพิ่มบันทึก'} onClose={onClose}>
      {target && <EntryForm key={target.entry?.id ?? `${target.week}|${target.areaId}`} target={target} areas={areas} today={today} onClose={onClose} />}
    </Dialog>
  )
}

function EntryForm({ target, areas, today, onClose }: { target: EntryTarget; areas: CvArea[]; today: string; onClose: () => void }) {
  const { saveEntry, deleteEntry } = useCvMutations()
  const e = target.entry
  const [areaId, setAreaId] = useState(e?.area_id ?? target.areaId ?? areas[0]?.id ?? '')
  const [date, setDate] = useState(e?.week_start ?? target.week ?? today)
  const [title, setTitle] = useState(e?.title ?? '')
  const [note, setNote] = useState(e?.note ?? '')
  const [tags, setTags] = useState(e?.tags.join(', ') ?? '')
  const [vals, setVals] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(e?.metric_values ?? {}).map(([k, v]) => [k, String(v)])))
  const [titleError, setTitleError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const area = areas.find((a) => a.id === areaId)

  async function submit(ev: React.FormEvent) {
    ev.preventDefault()
    const t = title.trim()
    setTitleError(t ? null : 'ใส่หัวข้อก่อน')
    if (!t || !area) return
    if (!validDate(date)) return setError('เลือกวันที่ให้ถูกต้อง')
    const metric_values: Record<string, number> = { ...(e?.metric_values ?? {}) }
    for (const m of area.metrics) {
      const raw = (vals[m.id] ?? '').trim()
      if (raw === '') delete metric_values[m.id]
      else if (Number.isFinite(Number(raw))) metric_values[m.id] = Number(raw)
    }
    const tagList = [...new Set(tags.split(',').map((x) => x.trim().replace(/^#/, '').slice(0, 40)).filter(Boolean))].slice(0, 20)
    try {
      await saveEntry.mutateAsync({ id: e?.id, area_id: area.id, week_start: getWeekStart(date), title: t, note: note.trim(), metric_values, tags: tagList })
      onClose()
    } catch (err) {
      setError(errorMessage(cvErrorCode(err)))
    }
  }

  async function remove() {
    if (!e) return
    try {
      await deleteEntry.mutateAsync(e.id)
      onClose()
    } catch (err) {
      setError(errorMessage(cvErrorCode(err)))
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex max-h-[70vh] flex-col gap-4 overflow-y-auto p-0.5">
      <fieldset className="m-0 border-0 p-0">
        <legend className="mb-2 text-sm font-semibold">ด้าน</legend>
        <div className="flex flex-wrap gap-2">
          {areas.map((a) => (
            <button
              key={a.id}
              type="button"
              aria-pressed={a.id === areaId}
              onClick={() => setAreaId(a.id)}
              className="press flex min-h-[44px] items-center gap-2 rounded-[12px] border bg-transparent px-3 text-[15px] text-[var(--ink)]"
              style={{ borderColor: a.id === areaId ? areaColor(a.color) : 'var(--line)', background: a.id === areaId ? `${areaColor(a.color)}22` : 'transparent' }}
            >
              <AreaTile icon={a.icon_key} color={a.color} size={26} />
              {a.name}
            </button>
          ))}
        </div>
      </fieldset>
      <Field label="วันใดก็ได้ในสัปดาห์" type="date" value={date} min="2000-01-03" max="2100-12-27" onChange={(ev) => setDate(ev.target.value)} hint={validDate(date) ? `จะบันทึกในสัปดาห์ ${rangeText(getWeekStart(date))}` : undefined} />
      <Field label="หัวข้อ" value={title} maxLength={200} error={titleError} onChange={(ev) => setTitle(ev.target.value)} autoFocus />
      <div className="flex flex-col gap-1.5">
        <label htmlFor="cv-note" className="text-sm font-semibold">
          โน้ต
        </label>
        <textarea id="cv-note" rows={4} maxLength={20000} value={note} onChange={(ev) => setNote(ev.target.value)} className="field h-auto resize-y py-3" />
      </div>
      {area && area.metrics.length > 0 && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {area.metrics.map((m) => (
            <Field
              key={m.id}
              label={`${m.label}${m.unit ? ` (${m.unit})` : ''}`}
              type="number"
              step="any"
              inputMode="decimal"
              value={vals[m.id] ?? ''}
              onChange={(ev) => setVals((v) => ({ ...v, [m.id]: ev.target.value }))}
            />
          ))}
        </div>
      )}
      <Field label="แท็ก คั่นด้วยจุลภาค" value={tags} onChange={(ev) => setTags(ev.target.value)} />
      {error && (
        <p role="alert" className="m-0 text-[13px] font-semibold text-[var(--danger)]">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-end gap-2">
        {e && (
          <Button variant="danger" className="mr-auto" loading={deleteEntry.isPending} onClick={() => (confirmDelete ? void remove() : setConfirmDelete(true))}>
            {confirmDelete ? 'ยืนยันลบ' : 'ลบบันทึก'}
          </Button>
        )}
        <Button variant="secondary" onClick={onClose}>
          ยกเลิก
        </Button>
        <Button type="submit" loading={saveEntry.isPending}>
          บันทึก
        </Button>
      </div>
    </form>
  )
}
