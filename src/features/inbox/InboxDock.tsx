import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Icon, QueryError, Skeleton } from '../../components/ui'
import { formatDateShort } from '../../lib/format'
import { StellaReport } from '../ai/StellaReport'
import { useToday } from '../today/useToday'
import { useMail } from './useInbox'

/** "ชื่อ <a@b.com>" → "ชื่อ" */
function senderName(from: string) {
  return from.replace(/\s*<[^>]*>\s*$/, '').replace(/^"|"$/g, '') || from
}

function when(iso: string) {
  const d = new Date(iso)
  const ymd = d.toLocaleDateString('en-CA')
  return `${formatDateShort(ymd)} ${d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} น.`
}

/** ปุ่มกล่องจดหมายมุมขวาบนทุกหน้า: รายงานจาก Stella และอีเมลยังไม่อ่าน */
export function InboxDock() {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLElement>(null)
  const { pathname } = useLocation()
  const mail = useMail()
  const today = useToday()
  const items = mail.data ?? []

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
        aria-label={items.length ? `กล่องจดหมาย ยังไม่อ่าน ${items.length} ฉบับ` : 'กล่องจดหมาย'}
        className="glass press fixed right-3 top-3 z-50 grid h-12 w-12 place-items-center rounded-[16px] p-0 text-[var(--ink)] sm:right-5"
      >
        <Icon name="mail" size={22} />
        {items.length > 0 && (
          <span aria-hidden="true" className="num absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-[var(--accent)] px-1 text-[12px] font-bold text-white">
            {items.length}
          </span>
        )}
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
          {today.data && <StellaReport day={today.data.day} quests={today.data.quests} />}
          <section aria-labelledby="mail-h" className="flex flex-col gap-2">
            <h3 id="mail-h" className="m-0 text-base font-bold">
              อีเมลยังไม่อ่านใน 24 ชม.
            </h3>
            {mail.isPending && <Skeleton rows={2} />}
            {mail.isError && <QueryError message="โหลดกล่องจดหมายไม่สำเร็จ" onRetry={() => void mail.refetch()} />}
            {mail.isSuccess && !items.length && (
              <p className="m-0 text-[15px] text-[var(--ink-soft)]">
                ไม่มีจดหมายใหม่ ถ้ายังไม่ได้เชื่อม Gmail ตั้งค่าได้ที่ <Link to="/settings">หน้าตั้งค่า</Link>
              </p>
            )}
            {items.length > 0 && (
              <ul className="m-0 flex list-none flex-col gap-2 p-0">
                {items.map((m) => (
                  <li key={m.thread_id}>
                    <a
                      href={`https://mail.google.com/mail/u/0/#all/${encodeURIComponent(m.thread_id)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="pane press flex min-h-11 flex-col rounded-[14px] px-3 py-2 text-[var(--ink)] no-underline"
                    >
                      <span className="truncate text-[15px] font-semibold">{m.subject || '(ไม่มีหัวข้อ)'}</span>
                      <span className="truncate text-[13px] text-[var(--ink-soft)]">
                        {senderName(m.sender)} · {when(m.sent_at)}
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </section>
    </>
  )
}
