import { useRef, useState } from 'react'
import { Button, Dialog, Field, Glass, Icon, IconButton, useToast } from '../../components/ui'
import { errorMessage } from '../../lib/api/errors'
import { formatNumber } from '../../lib/format'
import { AreaTile } from './AreaIcon'
import { buildExport, parseImport, type CvImport } from './importExport'
import type { Agg, CvArea, CvEntry, CvMetric } from './types'
import { AGG_LABEL, CV_COLORS, CV_ICONS, STARTER_AREAS, areaColor } from './types'
import { cvErrorCode, reorderAreas, useCvMutations } from './useCv'

type AreaValue = Pick<CvArea, 'name' | 'icon_key' | 'color' | 'goal' | 'metrics'>

function ErrorLine({ error }: { error: string | null }) {
  return error ? (
    <p role="alert" className="m-0 text-[13px] font-semibold text-[var(--danger)]">
      {error}
    </p>
  ) : null
}

export function AreasTab({ areas, entries }: { areas: CvArea[]; entries: CvEntry[] }) {
  const { saveArea, hideArea, moveAreas, deleteArea, importData } = useCvMutations()
  const toast = useToast()
  const [editing, setEditing] = useState<CvArea | 'new' | null>(null)
  const [removing, setRemoving] = useState<CvArea | null>(null)
  const [pending, setPending] = useState<CvImport | null>(null)
  const [error, setError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const nextOrder = areas.length ? Math.max(...areas.map((a) => a.sort_order)) + 1 : 0

  async function run(p: Promise<unknown>): Promise<boolean> {
    setError(null)
    try {
      await p
      return true
    } catch (e) {
      setError(errorMessage(cvErrorCode(e)))
      return false
    }
  }

  async function addStarters() {
    await run(
      (async () => {
        for (const [i, s] of STARTER_AREAS.entries()) await saveArea.mutateAsync({ ...s, goal: '', sort_order: nextOrder + i })
      })(),
    )
  }

  function download() {
    const url = URL.createObjectURL(new Blob([buildExport(areas, entries)], { type: 'application/json' }))
    Object.assign(document.createElement('a'), { href: url, download: `cv-timeline-${new Date().toISOString().slice(0, 10)}.json` }).click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
    toast.show('ส่งออกไฟล์สำรองแล้ว')
  }

  async function pick(file: File | undefined) {
    if (fileRef.current) fileRef.current.value = ''
    if (!file) return
    try {
      setPending(parseImport(JSON.parse(await file.text())))
    } catch (e) {
      toast.show(`นำเข้าไม่ได้: ${e instanceof SyntaxError ? 'ไฟล์ไม่ใช่ JSON ที่ถูกต้อง' : (e as Error).message}`, 'error')
    }
  }

  async function doImport(mode: 'merge' | 'replace') {
    if (!pending) return
    try {
      const r = await importData.mutateAsync({ data: pending, mode, areas, entries })
      toast.show(`นำเข้าแล้ว: เพิ่ม ${formatNumber(r.areas)} ด้าน ${formatNumber(r.entries)} บันทึก`)
    } catch (e) {
      toast.show(errorMessage(cvErrorCode(e)), 'error')
    }
    setPending(null)
  }

  return (
    <div className="flex flex-col gap-5">
      <Glass as="section" aria-labelledby="cv-areas-h" className="flex flex-col gap-3 p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="cv-areas-h" className="m-0 text-xl font-bold">
            ด้านที่บันทึก
          </h2>
          <Button
            variant="secondary"
            onClick={() => {
              setError(null)
              setEditing('new')
            }}
          >
            เพิ่มด้าน
          </Button>
        </div>
        {areas.length === 0 && (
          <div className="pane flex flex-col gap-3 p-4">
            <p className="m-0 text-[15px] text-[var(--ink-soft)]">ยังไม่มีด้าน เพิ่มด้านแรก หรือเพิ่มด้านตัวอย่าง 7 ด้าน (ชีวิตประจำวัน การลงทุน วิชาการ สุขภาพ การเงิน งาน ความสัมพันธ์) พร้อมตัวเลขที่ติดตาม</p>
            <div>
              <Button variant="secondary" loading={saveArea.isPending} onClick={() => void addStarters()}>
                เพิ่มด้านตัวอย่าง 7 ด้าน
              </Button>
            </div>
          </div>
        )}
        <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
          {areas.map((a, i) => {
            const n = entries.filter((e) => e.area_id === a.id).length
            return (
              <li key={a.id} className={`pane flex flex-wrap items-center gap-2 rounded-[14px] px-3 py-2 ${a.hidden ? 'opacity-60' : ''}`}>
                <AreaTile icon={a.icon_key} color={a.color} />
                <span className="flex min-w-0 flex-[1_1_140px] flex-col">
                  <span className="break-words">{a.name}</span>
                  <span className="text-sm text-[var(--ink-soft)]">
                    {a.hidden ? 'ซ่อนอยู่, ' : ''}
                    {formatNumber(n)} บันทึก
                  </span>
                </span>
                <span className="ml-auto flex flex-wrap">
                  <IconButton aria-label={`เลื่อน ${a.name} ขึ้น`} disabled={i === 0 || moveAreas.isPending} onClick={() => void run(moveAreas.mutateAsync(reorderAreas(areas, i, -1)))}>
                    <Icon name="chevron-left" className="rotate-90" />
                  </IconButton>
                  <IconButton aria-label={`เลื่อน ${a.name} ลง`} disabled={i === areas.length - 1 || moveAreas.isPending} onClick={() => void run(moveAreas.mutateAsync(reorderAreas(areas, i, 1)))}>
                    <Icon name="chevron-right" className="rotate-90" />
                  </IconButton>
                  <IconButton aria-label={`${a.hidden ? 'แสดง' : 'ซ่อน'} ${a.name}`} onClick={() => void run(hideArea.mutateAsync({ id: a.id, hidden: !a.hidden }))}>
                    <Icon name={a.hidden ? 'eyeOff' : 'eye'} />
                  </IconButton>
                  <IconButton
                    aria-label={`แก้ไข ${a.name}`}
                    onClick={() => {
                      setError(null)
                      setEditing(a)
                    }}
                  >
                    <Icon name="edit" />
                  </IconButton>
                  <IconButton
                    aria-label={`ลบ ${a.name}`}
                    onClick={() => {
                      setError(null)
                      setRemoving(a)
                    }}
                  >
                    <Icon name="trash" />
                  </IconButton>
                </span>
              </li>
            )
          })}
        </ul>
        {!editing && !removing && <ErrorLine error={error} />}
      </Glass>

      <Glass as="section" aria-labelledby="cv-backup-h" className="flex flex-col gap-3 p-6">
        <h2 id="cv-backup-h" className="m-0 text-xl font-bold">
          สำรองและนำเข้า
        </h2>
        <p className="m-0 max-w-[65ch] text-[15px] text-[var(--ink-soft)]">ข้อมูลเก็บในบัญชีของคุณและซิงก์ทุกเครื่อง ส่งออกเป็นไฟล์ไว้เป็นระยะได้ และนำเข้าไฟล์ที่ส่งออกจาก cv-timeline.html ตัวเดิมได้</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={download}>
            ส่งออกไฟล์สำรอง
          </Button>
          <Button variant="secondary" onClick={() => fileRef.current?.click()}>
            นำเข้าไฟล์
          </Button>
          <label htmlFor="cv-file" className="sr-only">
            เลือกไฟล์ที่จะนำเข้า
          </label>
          <input id="cv-file" ref={fileRef} type="file" accept=".json,application/json" hidden onChange={(e) => void pick(e.target.files?.[0])} />
        </div>
      </Glass>

      <Dialog open={editing !== null} title={editing === 'new' ? 'เพิ่มด้าน' : 'แก้ไขด้าน'} onClose={() => setEditing(null)}>
        {editing && (
          <AreaForm
            key={editing === 'new' ? 'new' : editing.id}
            area={editing === 'new' ? null : editing}
            usedColors={areas.map((a) => a.color)}
            error={error}
            busy={saveArea.isPending}
            onCancel={() => setEditing(null)}
            onSubmit={async (v) => {
              if (await run(saveArea.mutateAsync(editing === 'new' ? { ...v, sort_order: nextOrder } : { ...v, id: editing.id }))) setEditing(null)
            }}
          />
        )}
      </Dialog>

      <Dialog open={removing !== null} title={`ลบด้าน “${removing?.name ?? ''}”`} onClose={() => setRemoving(null)}>
        {removing && (
          <DeleteForm
            area={removing}
            areas={areas}
            count={entries.filter((e) => e.area_id === removing.id).length}
            error={error}
            busy={deleteArea.isPending}
            onCancel={() => setRemoving(null)}
            onSubmit={async (moveTo) => {
              if (await run(deleteArea.mutateAsync({ id: removing.id, moveTo }))) setRemoving(null)
            }}
          />
        )}
      </Dialog>

      <Dialog open={pending !== null} title="นำเข้าไฟล์" onClose={() => setPending(null)}>
        <p className="m-0 text-[15px]">
          ในไฟล์มี {formatNumber(pending?.entries.length ?? 0)} บันทึก และ {formatNumber(pending?.areas.length ?? 0)} ด้าน
        </p>
        <p className="mb-4 mt-2 text-[15px] text-[var(--ink-soft)]">
          “รวม” เก็บข้อมูลปัจจุบันไว้ ด้านชื่อเดียวกันจะรวมเป็นด้านเดียว และบันทึกที่ซ้ำ (ด้าน สัปดาห์ และหัวข้อเหมือนกัน) จะข้าม ส่วน “แทนที่ทั้งหมด” จะลบข้อมูล CV ปัจจุบันแล้วใช้ข้อมูลในไฟล์แทน
        </p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={() => setPending(null)}>
            ยกเลิก
          </Button>
          <Button variant="danger" loading={importData.isPending} onClick={() => void doImport('replace')}>
            แทนที่ทั้งหมด
          </Button>
          <Button loading={importData.isPending} onClick={() => void doImport('merge')}>
            รวม
          </Button>
        </div>
      </Dialog>
    </div>
  )
}

function DeleteForm({ area, areas, count, error, busy, onCancel, onSubmit }: { area: CvArea; areas: CvArea[]; count: number; error: string | null; busy: boolean; onCancel: () => void; onSubmit: (moveTo: string | null) => Promise<void> }) {
  const others = areas.filter((a) => a.id !== area.id)
  const [to, setTo] = useState(others[0]?.id ?? '')
  return (
    <div className="flex flex-col gap-3">
      {count ? (
        <div className="flex flex-col gap-1.5">
          <p className="m-0 text-[15px]">ด้านนี้มี {formatNumber(count)} บันทึก เลือกว่าจะทำอย่างไรกับบันทึกเหล่านี้</p>
          <label htmlFor="cv-del-to" className="text-sm font-semibold">
            บันทึกในด้านนี้
          </label>
          <select id="cv-del-to" className="field" value={to} onChange={(e) => setTo(e.target.value)}>
            {others.map((o) => (
              <option key={o.id} value={o.id}>
                ย้ายไป {o.name}
              </option>
            ))}
            <option value="">ลบทั้งหมดไปด้วย</option>
          </select>
        </div>
      ) : (
        <p className="m-0 text-[15px]">ด้านนี้ยังไม่มีบันทึก</p>
      )}
      <ErrorLine error={error} />
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>
          ไม่ลบ
        </Button>
        <Button variant="danger" loading={busy} onClick={() => void onSubmit(count && to ? to : null)}>
          ลบด้านนี้
        </Button>
      </div>
    </div>
  )
}

function AreaForm({ area, usedColors, error, busy, onCancel, onSubmit }: { area: CvArea | null; usedColors: string[]; error: string | null; busy: boolean; onCancel: () => void; onSubmit: (v: AreaValue) => Promise<void> }) {
  const free = Object.keys(CV_COLORS).find((c) => !usedColors.includes(c)) ?? 'c1'
  const [name, setName] = useState(area?.name ?? '')
  const [icon, setIcon] = useState(area?.icon_key ?? 'target')
  const [color, setColor] = useState(area?.color ?? free)
  const [goal, setGoal] = useState(area?.goal ?? '')
  const [metrics, setMetrics] = useState<CvMetric[]>(area?.metrics ?? [])
  const [nameError, setNameError] = useState<string | null>(null)
  const setMetric = (i: number, patch: Partial<CvMetric>) => setMetrics((m) => m.map((x, j) => (j === i ? { ...x, ...patch } : x)))

  function submit(ev: React.FormEvent) {
    ev.preventDefault()
    const n = name.trim()
    setNameError(n ? null : 'ใส่ชื่อด้านก่อน')
    if (!n) return
    void onSubmit({ name: n, icon_key: icon, color, goal: goal.trim(), metrics: metrics.map((m) => ({ ...m, label: m.label.trim(), unit: m.unit.trim() })).filter((m) => m.label) })
  }

  return (
    <form onSubmit={submit} noValidate className="flex max-h-[70vh] flex-col gap-4 overflow-y-auto p-0.5">
      <Field label="ชื่อด้าน" value={name} maxLength={80} error={nameError} onChange={(e) => setName(e.target.value)} autoFocus />
      <fieldset className="m-0 border-0 p-0">
        <legend className="mb-2 text-sm font-semibold">ไอคอน</legend>
        <div className="flex flex-wrap gap-1">
          {CV_ICONS.map((i) => (
            <button
              key={i.key}
              type="button"
              aria-pressed={icon === i.key}
              aria-label={`ไอคอน${i.label}`}
              onClick={() => setIcon(i.key)}
              className="press grid h-11 w-11 place-items-center rounded-[12px] bg-transparent p-0 text-[var(--ink)]"
              style={{ border: `2px solid ${icon === i.key ? 'var(--ink)' : 'transparent'}` }}
            >
              <Icon name={i.key} size={20} />
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset className="m-0 border-0 p-0">
        <legend className="mb-2 text-sm font-semibold">สี</legend>
        <div className="flex flex-wrap items-center gap-1">
          {Object.entries(CV_COLORS).map(([k, hex], i) => (
            <button key={k} type="button" aria-pressed={color === k} aria-label={`สีที่ ${i + 1}`} onClick={() => setColor(k)} className="grid h-11 w-9 place-items-center border-0 bg-transparent p-0">
              <span className="h-7 w-7 rounded-full" style={{ background: hex, outline: color === k ? '2px solid var(--ink)' : 'none', outlineOffset: 2 }} />
            </button>
          ))}
          <label className="ml-1 grid h-11 w-11 cursor-pointer place-items-center" title="สีกำหนดเอง">
            <span className="sr-only">สีกำหนดเอง</span>
            <input type="color" value={areaColor(color).toLowerCase()} onChange={(e) => setColor(e.target.value.toUpperCase())} className="h-8 w-8 cursor-pointer rounded-full border border-[var(--line)] bg-transparent p-0.5" />
          </label>
        </div>
      </fieldset>
      <Field label="เป้าหมาย (ไม่บังคับ)" value={goal} maxLength={300} onChange={(e) => setGoal(e.target.value)} />
      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="mb-1 text-sm font-semibold">ตัวเลขที่ติดตาม</legend>
        <p className="m-0 text-sm text-[var(--ink-soft)]">กรอกในแต่ละสัปดาห์ แล้วดูผลสรุปเป็นกราฟในแดชบอร์ด</p>
        {metrics.map((m, i) => (
          <div key={m.id} className="pane grid grid-cols-2 gap-2 rounded-[14px] p-2.5">
            <input aria-label="ชื่อตัวเลข" placeholder="เช่น หน้าที่อ่าน" maxLength={80} className="field" value={m.label} onChange={(e) => setMetric(i, { label: e.target.value })} />
            <input aria-label="หน่วย" placeholder="หน่วย" maxLength={30} className="field" value={m.unit} onChange={(e) => setMetric(i, { unit: e.target.value })} />
            <select aria-label="วิธีสรุป" className="field" value={m.agg} onChange={(e) => setMetric(i, { agg: e.target.value as Agg })}>
              {Object.entries(AGG_LABEL).map(([k, t]) => (
                <option key={k} value={k}>
                  {t}
                </option>
              ))}
            </select>
            <Button variant="secondary" aria-label={`ลบตัวเลข ${m.label || i + 1}`} onClick={() => setMetrics((l) => l.filter((_, j) => j !== i))}>
              ลบ
            </Button>
          </div>
        ))}
        {metrics.length < 12 && (
          <div>
            <Button variant="secondary" onClick={() => setMetrics((l) => [...l, { id: crypto.randomUUID().slice(0, 8), label: '', unit: '', agg: 'sum' }])}>
              เพิ่มตัวเลข
            </Button>
          </div>
        )}
      </fieldset>
      <ErrorLine error={error} />
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>
          ยกเลิก
        </Button>
        <Button type="submit" loading={busy}>
          บันทึก
        </Button>
      </div>
    </form>
  )
}
