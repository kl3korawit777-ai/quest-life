import { useEffect, useState } from 'react'
import { Button, Dialog } from '../../components/ui'
import { formatMinutes } from '../../lib/format'
import { formatTimeBkk } from '../quests/questLabels'

interface Props {
  open: boolean
  elapsedMinutes: number
  startedAt: string | null
  busy: boolean
  onClose: () => void
  onSaveAll: () => void
  onOverride: (minutes: number) => void
  onDiscard: () => void
}

/** Dialog ลืมหยุดจับเวลา (ได้ timer_needs_confirm): บันทึกทั้งหมด / แก้นาที / ทิ้ง */
export function StopTimerDialog({ open, elapsedMinutes, startedAt, busy, onClose, onSaveAll, onOverride, onDiscard }: Props) {
  const [minutes, setMinutes] = useState('60')
  useEffect(() => {
    if (open) setMinutes(String(Math.min(60, Math.max(1, elapsedMinutes))))
  }, [open, elapsedMinutes])

  const n = Number(minutes)
  const valid = Number.isInteger(n) && n >= 1 && n <= 1440

  return (
    <Dialog open={open} title="จับเวลาไว้นานกว่า 6 ชั่วโมง" onClose={onClose}>
      <p className="mb-4 mt-0 text-[15px] text-[var(--ink-soft)]">
        {startedAt ? `เริ่มตั้งแต่ ${formatTimeBkk(startedAt)} ` : ''}รวม {formatMinutes(elapsedMinutes)} ลืมกดหยุดหรือเปล่า
      </p>
      <div className="flex flex-col gap-3">
        {elapsedMinutes <= 1440 && (
          <Button loading={busy} onClick={onSaveAll}>
            บันทึกทั้งหมด
          </Button>
        )}
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="stop-minutes" className="text-sm font-semibold">
              แก้เป็น (นาที)
            </label>
            <input
              id="stop-minutes"
              className="field num"
              style={{ width: 120 }}
              type="number"
              inputMode="numeric"
              min={1}
              max={1440}
              value={minutes}
              onChange={(e) => setMinutes(e.target.value)}
            />
          </div>
          <Button variant="secondary" loading={busy} disabled={!valid} onClick={() => onOverride(n)}>
            บันทึก {valid ? n : ''} นาที
          </Button>
        </div>
        {!valid && (
          <p role="alert" className="m-0 text-[13px] font-semibold text-[var(--danger)]">
            ใส่จำนวนนาที 1–1,440
          </p>
        )}
        <Button variant="danger" loading={busy} onClick={onDiscard}>
          ทิ้ง ไม่บันทึก
        </Button>
      </div>
    </Dialog>
  )
}
