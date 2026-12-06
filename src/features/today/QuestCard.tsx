import { useState } from 'react'
import { CoinIcon } from '../../components/ui'
import { formatNumber } from '../../lib/format'
import { formatTimeBkk, goalText } from '../quests/questLabels'
import type { TodayQuest, TodayTimer } from './useToday'

interface Props {
  quest: TodayQuest
  timer: TodayTimer | null
  /** นาทีที่ timer เดินอยู่ (เฉพาะเควสนี้) — แสดงเป็นแถบโปร่ง ยังไม่บันทึก */
  runningMinutes: number
  busy: boolean
  onLog: (value: number) => void
  onStartTimer: () => void
  onDeleteLog: (logId: string) => void
}

const TICK = 'M5 12.5l4.5 4.5L19 7.5'

export function QuestCard({ quest: q, timer, runningMinutes, busy, onLog, onStartTimer, onDeleteLog }: Props) {
  const [showLogs, setShowLogs] = useState(false)
  const color = q.category?.color ?? 'var(--ink-soft)'
  const done = q.goal_type === 'check' ? q.day_done : q.completed
  const timerOnThis = timer?.quest_id === q.id
  const pct = Math.min(100, Math.round((q.progress / q.goal_value) * 100))
  const pctRunning = Math.min(100 - pct, Math.round((runningMinutes / q.goal_value) * 100))
  const weekly = q.schedule.kind === 'times_per_week'

  return (
    <div className="pane flex flex-col gap-2 px-4 py-3.5" style={{ borderRadius: 18 }}>
      <div className="flex flex-wrap items-center gap-3.5">
        <div className="flex min-w-0 flex-[1_1_220px] flex-col gap-1.5">
          <div className="flex items-center gap-2 text-[13px] text-[var(--ink-soft)]">
            {q.category && <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: color }} />}
            {q.category?.name ?? 'ไม่มีหมวด'}
            <span className="ml-auto inline-flex items-center gap-1 font-semibold text-[var(--ink)]">
              <CoinIcon size={14} />
              <span className="num">{formatNumber(q.coins)}</span>
            </span>
          </div>
          <div className="text-[17px] font-semibold" style={{ textDecoration: done ? 'line-through' : 'none', opacity: done ? 0.6 : 1 }}>
            {q.title}
          </div>
          {weekly && (
            <div className="text-[13px] text-[var(--ink-soft)]">
              สัปดาห์นี้ <span className="num font-semibold text-[var(--ink)]">{q.week_days_done}/{q.week_target}</span> วัน
              {q.completed ? ' · ครบแล้ว' : ''}
            </div>
          )}
          {q.goal_type !== 'check' && (
            <div className="flex items-center gap-2.5">
              <div
                role="progressbar"
                aria-label={`ความคืบหน้า ${q.title}`}
                aria-valuemin={0}
                aria-valuemax={q.goal_value}
                aria-valuenow={Math.min(q.progress, q.goal_value)}
                className="flex h-1.5 flex-1 overflow-hidden rounded-full bg-[rgba(19,48,58,0.1)]"
              >
                <div style={{ width: `${pct}%`, background: color, transition: 'width .5s ease' }} />
                {pctRunning > 0 && <div style={{ width: `${pctRunning}%`, background: color, opacity: 0.35, transition: 'width .5s ease' }} />}
              </div>
              <span className="num whitespace-nowrap text-sm font-semibold">
                {q.progress}
                {runningMinutes > 0 ? <span className="opacity-60">+{runningMinutes}</span> : null}/{q.goal_value}
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          {q.goal_type === 'check' && (
            <button
              type="button"
              className="press grid h-12 w-12 place-items-center rounded-full"
              aria-pressed={done}
              aria-label={done ? `ยกเลิกการทำ ${q.title}` : `ทำ ${q.title} เสร็จ`}
              disabled={busy}
              onClick={() => onLog(done ? -1 : 1)}
              style={{
                border: `2px solid ${done ? 'var(--accent)' : 'rgba(19,48,58,0.35)'}`,
                background: done ? 'var(--accent)' : 'rgba(255,255,255,0.5)',
              }}
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={done ? '#fff' : 'rgba(19,48,58,0.35)'} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d={TICK} />
              </svg>
            </button>
          )}
          {q.goal_type === 'count' && (
            <>
              <button
                type="button"
                className="press h-11 w-11 rounded-[14px] border border-[rgba(19,48,58,0.15)] bg-white/60 text-xl text-[var(--ink)]"
                aria-label={`ลด ${q.title} หนึ่งข้อ`}
                disabled={busy || q.progress <= 0}
                onClick={() => onLog(-1)}
              >
                −
              </button>
              <button
                type="button"
                className="press h-11 min-w-16 rounded-[14px] border-0 bg-[var(--accent)] px-3.5 text-[15px] font-semibold text-white"
                aria-label={`เพิ่ม ${q.title} หนึ่งข้อ`}
                disabled={busy}
                onClick={() => onLog(1)}
              >
                +1 ข้อ
              </button>
            </>
          )}
          {q.goal_type === 'minutes' && (
            <>
              <button
                type="button"
                className="press h-11 rounded-[14px] border border-[rgba(19,48,58,0.15)] bg-white/60 px-3 text-sm font-semibold text-[var(--ink)]"
                disabled={busy}
                onClick={() => onLog(15)}
              >
                +15 นาที
              </button>
              <button
                type="button"
                className="press inline-flex h-11 items-center gap-2 rounded-[14px] border-0 px-4 text-[15px] font-semibold text-white"
                style={{ background: timerOnThis ? 'var(--timer-on)' : 'var(--timer)' }}
                disabled={busy || timerOnThis || (timer !== null && !timerOnThis)}
                onClick={onStartTimer}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M8 5v14l11-7z" />
                </svg>
                {timerOnThis ? 'กำลังจับเวลา' : timer ? `กำลังจับเวลา: ${timer.title}` : 'จับเวลา'}
              </button>
            </>
          )}
        </div>
      </div>

      {q.today_logs.length > 0 && (
        <div>
          <button
            type="button"
            className="press min-h-11 rounded-xl border-0 bg-transparent px-1 text-[13px] font-semibold text-[var(--ink-soft)] underline"
            aria-expanded={showLogs}
            onClick={() => setShowLogs((v) => !v)}
          >
            {showLogs ? 'ซ่อนบันทึกวันนี้' : `ดูบันทึกวันนี้ (${q.today_logs.length})`}
          </button>
          {showLogs && (
            <ul className="m-0 flex list-none flex-col p-0">
              {q.today_logs.map((l) => (
                <li key={l.id} className="flex min-h-11 items-center gap-3 border-t border-[rgba(19,48,58,0.07)] text-sm">
                  <span className="num w-12 text-[var(--ink-soft)]">{formatTimeBkk(l.created_at)}</span>
                  <span className="num flex-1 font-semibold">
                    {l.value > 0 ? '+' : '−'}
                    {Math.abs(l.value)} {q.goal_type === 'minutes' ? 'นาที' : q.goal_type === 'count' ? 'ครั้ง' : ''}
                    <span className="ml-2 font-normal text-[var(--ink-soft)]">{l.source === 'timer' ? 'จับเวลา' : 'บันทึกเอง'}</span>
                  </span>
                  <button
                    type="button"
                    className="press grid h-11 w-11 place-items-center rounded-xl border-0 bg-transparent text-[var(--ink-soft)]"
                    aria-label={`ลบบันทึก ${l.value > 0 ? '+' : '−'}${Math.abs(l.value)} ของ ${q.title}`}
                    disabled={busy}
                    onClick={() => onDeleteLog(l.id)}
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" />
                    </svg>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <span className="sr-only">{goalText(q.goal_type, q.goal_value)}</span>
    </div>
  )
}
