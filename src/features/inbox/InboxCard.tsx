import { Link } from 'react-router-dom'
import { Glass, QueryError, Skeleton } from '../../components/ui'
import { formatDateShort } from '../../lib/format'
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

export function InboxCard() {
  const mail = useMail()
  const items = mail.data ?? []
  return (
    <Glass as="section" aria-labelledby="inbox-h" className="flex flex-col gap-3 p-[22px]">
      <div className="flex items-baseline justify-between gap-2 px-1">
        <h2 id="inbox-h" className="m-0 text-xl font-bold">
          กล่องจดหมาย
        </h2>
        <span className="text-[13px] text-[var(--ink-soft)]">ยังไม่อ่านใน 24 ชม.</span>
      </div>
      {mail.isPending && <Skeleton rows={2} />}
      {mail.isError && <QueryError message="โหลดกล่องจดหมายไม่สำเร็จ" onRetry={() => void mail.refetch()} />}
      {mail.isSuccess && !items.length && (
        <p className="m-0 px-1 text-[15px] text-[var(--ink-soft)]">
          ไม่มีจดหมายใหม่ ถ้ายังไม่ได้เชื่อม Gmail ตั้งค่าได้ที่ <Link to="/settings">หน้าตั้งค่า</Link>
        </p>
      )}
      {items.length > 0 && (
        <ul className="m-0 flex max-h-[320px] list-none flex-col gap-2 overflow-y-auto p-0">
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
    </Glass>
  )
}
