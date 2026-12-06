import { Button, Glass } from '../../components/ui'
import type { TodayTimer } from '../today/useToday'

/** h:mm:ss เมื่อเกิน 1 ชม. มิฉะนั้น mm:ss */
export function formatElapsed(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds))
  const pad = (n: number) => String(n).padStart(2, '0')
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  return h > 0 ? `${h}:${pad(m)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`
}

interface Props {
  timer: TodayTimer | null
  elapsedSeconds: number
  busy: boolean
  onStop: () => void
  onCancel: () => void
}

export function TimerPanel({ timer, elapsedSeconds, busy, onStop, onCancel }: Props) {
  return (
    <Glass as="section" aria-labelledby="tm-h" className="flex flex-col gap-2.5 p-6">
      <h2 id="tm-h" className="m-0 text-[17px] font-bold">
        จับเวลา
      </h2>
      <span className="text-sm text-[var(--ink-soft)]">{timer ? timer.title : 'กด “จับเวลา” ที่เควสแบบนาที เพื่อเริ่ม'}</span>
      <span
        role="timer"
        className="num text-[52px] font-semibold leading-[1.05] tracking-[-1px]"
        style={{ color: timer ? 'var(--timer-on)' : 'var(--ink)' }}
      >
        {formatElapsed(timer ? elapsedSeconds : 0)}
      </span>
      {timer ? (
        <>
          <p className="m-0 text-[13px] text-[var(--ink-soft)]">ระหว่างเดินยังไม่บันทึก จะบันทึกเมื่อกดหยุด</p>
          <div className="flex gap-2">
            <button
              type="button"
              className="press inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl border-0 text-base font-semibold text-white"
              style={{ background: 'var(--timer-on)' }}
              disabled={busy}
              aria-busy={busy || undefined}
              onClick={onStop}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M7 6h4v12H7zM13 6h4v12h-4z" />
              </svg>
              หยุดและบันทึก
            </button>
            <Button variant="secondary" disabled={busy} onClick={onCancel}>
              ยกเลิก
            </Button>
          </div>
        </>
      ) : null}
    </Glass>
  )
}
