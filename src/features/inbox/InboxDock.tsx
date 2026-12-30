import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Icon } from '../../components/ui'
import { useAiPref, useAiReport } from '../ai/useAi'
import { StellaReport } from '../ai/StellaReport'
import { useToday } from '../today/useToday'

/** ปุ่มกล่องจดหมายมุมขวาบนทุกหน้า: สรุปอีเมลและรายงานจาก Stella */
export function InboxDock() {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLElement>(null)
  const { pathname } = useLocation()
  const report = useAiReport()
  const mailOn = useAiPref('mail', () => undefined).query.data
  const today = useToday()
  const r = report.data

  // เปลี่ยนหน้า (เช่นกด “เปิดดู” ข้อเสนอ) แล้วปิดเอง
  useEffect(() => setOpen(false), [pathname])
  useEffect(() => {
    if (open) panel.current?.focus()
  }, [open])

  function close() {
    setOpen(false)
    button.current?.focus()
  }

  return (
    <>
      <button
        ref={button}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="inbox-panel"
        aria-label="กล่องจดหมาย"
        className="glass press fixed right-3 top-3 z-50 grid h-12 w-12 place-items-center rounded-[16px] p-0 text-[var(--ink)] sm:right-5"
      >
        <Icon name="mail" size={22} />
      </button>
      <section
        ref={panel}
        id="inbox-panel"
        role="dialog"
        aria-labelledby="inbox-h"
        tabIndex={-1}
        hidden={!open}
        onKeyDown={(e) => e.key === 'Escape' && close()}
        className="glass fixed right-3 top-[68px] z-50 box-border max-h-[calc(100dvh-80px)] w-[min(420px,calc(100vw-24px))] overflow-y-auto rounded-[24px] p-4 sm:right-5"
      >
        <div className="flex flex-col gap-4">
          <header className="flex items-center gap-2">
            <h2 id="inbox-h" className="m-0 flex-1 text-xl font-bold">
              กล่องจดหมาย
            </h2>
            <button type="button" onClick={close} aria-label="ปิดกล่องจดหมาย" className="press grid h-11 w-11 place-items-center rounded-[14px] border-0 bg-transparent p-0 text-[var(--ink-soft)]">
              <Icon name="close" size={20} />
            </button>
          </header>
          <section aria-labelledby="mail-h" className="flex flex-col gap-2">
            <h3 id="mail-h" className="m-0 text-base font-bold">
              สรุปอีเมลใน 1 วัน
            </h3>
            {mailOn === false ? (
              <p className="m-0 text-[15px] text-[var(--ink-soft)]">
                เปิด “ให้ Stella สรุปอีเมล” ใน <Link to="/settings">หน้าตั้งค่า</Link> ก่อน
              </p>
            ) : r?.mail_summary ? (
              <>
                <p className="m-0 text-[13px] text-[var(--ink-soft)]">
                  {r.day === today.data?.day ? 'วันนี้' : r.day} เวลา {new Date(r.created_at).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} น.
                </p>
                <p className="pane m-0 whitespace-pre-wrap break-words rounded-[14px] p-3 text-[15px]">{r.mail_summary}</p>
              </>
            ) : (
              <p className="m-0 text-[15px] text-[var(--ink-soft)]">ยังไม่มีสรุป กด “สรุปตอนนี้” ด้านล่าง</p>
            )}
          </section>
          {today.data && <StellaReport day={today.data.day} quests={today.data.quests} />}
        </div>
      </section>
    </>
  )
}
