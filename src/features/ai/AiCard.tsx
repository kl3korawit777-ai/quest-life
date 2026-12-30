import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Glass, useToast } from '../../components/ui'
import { errorMessage } from '../../lib/api/errors'
import { formatDateShort } from '../../lib/format'
import type { TodayQuest } from '../today/useToday'
import { orderDiffers } from './order'
import { callAi, useAiReport, useApplyOrder, useSummarize, type ChatMessage, type Suggestion } from './useAi'

const ACTION_LABEL = { add: 'เพิ่มเควส', pause: 'ปิดเควส', adjust: 'ปรับเควส' } as const

interface Turn extends ChatMessage {
  order?: string[]
  suggestions?: Suggestion[]
}

function Suggestions({ items, quests }: { items: Suggestion[]; quests: TodayQuest[] }) {
  const navigate = useNavigate()
  if (!items.length) return null
  return (
    <ul className="m-0 flex list-none flex-col gap-2 p-0">
      {items.map((s, i) => {
        const name = s.title || quests.find((q) => q.id === s.quest_id)?.title || 'เควสเดิม'
        return (
          <li key={i} className="pane flex flex-wrap items-center gap-2 rounded-[14px] px-3 py-2">
            <span className="min-w-0 flex-[1_1_180px]">
              <span className="block break-words text-[15px] font-semibold">
                {ACTION_LABEL[s.action]}: {name}
              </span>
              <span className="block text-[13px] text-[var(--ink-soft)]">{s.reason}</span>
            </span>
            <Button variant="secondary" onClick={() => navigate('/quests', { state: { suggestion: s } })}>
              เปิดดู
            </Button>
          </li>
        )
      })}
    </ul>
  )
}

function OrderProposal({ order, quests }: { order: string[]; quests: TodayQuest[] }) {
  const toast = useToast()
  const apply = useApplyOrder((code) => toast.show(errorMessage(code), 'error'))
  if (
    !orderDiffers(
      quests.map((q) => q.id),
      order,
    )
  )
    return null
  const titles = order.flatMap((id) => quests.find((q) => q.id === id) ?? [])
  return (
    <div className="pane flex flex-col gap-2 rounded-[14px] p-3">
      <span className="text-sm font-semibold">ลำดับที่แนะนำ</span>
      <ol className="m-0 pl-5 text-[15px]">
        {titles.map((q) => (
          <li key={q.id}>{q.title}</li>
        ))}
      </ol>
      <div>
        <Button variant="secondary" loading={apply.isPending} onClick={() => apply.mutate(order)}>
          ใช้ลำดับนี้
        </Button>
      </div>
    </div>
  )
}

function Chat({ quests }: { quests: TodayQuest[] }) {
  const [turns, setTurns] = useState<Turn[]>([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function send(e: React.FormEvent) {
    e.preventDefault()
    const content = text.trim()
    if (!content || busy) return
    const next: Turn[] = [...turns, { role: 'user', content }]
    setTurns(next)
    setText('')
    setBusy(true)
    setError(null)
    try {
      const r = await callAi({ mode: 'chat', messages: next.map(({ role, content: c }) => ({ role, content: c })) })
      setTurns([...next, { role: 'assistant', content: r.text, order: r.order, suggestions: r.quest_suggestions }])
    } catch (err) {
      setTurns(turns)
      setText(content)
      setError(errorMessage((err as Error).message))
    }
    setBusy(false)
  }

  return (
    <div className="flex flex-col gap-2">
      <div aria-live="polite" className="flex max-h-[360px] flex-col gap-2 overflow-y-auto">
        {turns.map((t, i) => (
          <div key={i} className={t.role === 'user' ? 'self-end max-w-[85%]' : 'flex flex-col gap-2'}>
            <p className={`m-0 whitespace-pre-wrap break-words text-[15px] ${t.role === 'user' ? 'pane rounded-[14px] px-3 py-2' : ''}`}>
              <span className="sr-only">{t.role === 'user' ? 'คุณ: ' : 'ผู้ช่วย: '}</span>
              {t.content}
            </p>
            {t.order && <OrderProposal order={t.order} quests={quests} />}
            {t.suggestions && <Suggestions items={t.suggestions} quests={quests} />}
          </div>
        ))}
        {busy && <p className="m-0 text-sm text-[var(--ink-soft)]">กำลังคิด…</p>}
      </div>
      {error && (
        <p role="alert" className="m-0 text-[13px] font-semibold text-[var(--danger)]">
          {error}
        </p>
      )}
      <form onSubmit={send} className="flex gap-2">
        <label htmlFor="ai-chat" className="sr-only">
          ข้อความถึงผู้ช่วย
        </label>
        <input id="ai-chat" className="field" style={{ flex: 1, minWidth: 0 }} value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} placeholder="ถามอะไรก็ได้เกี่ยวกับเควสและงาน" />
        <Button type="submit" loading={busy}>
          ส่ง
        </Button>
      </form>
    </div>
  )
}

export function AiCard({ day, quests }: { day: string; quests: TodayQuest[] }) {
  const toast = useToast()
  const report = useAiReport()
  const summarize = useSummarize((code) => toast.show(errorMessage(code), 'error'))
  const [chatOpen, setChatOpen] = useState(false)
  const r = report.data

  return (
    <Glass as="section" aria-labelledby="ai-h" className="flex flex-col gap-3 p-[22px]">
      <div className="flex flex-wrap items-center gap-2 px-1">
        <h2 id="ai-h" className="m-0 flex-1 text-xl font-bold">
          สรุปจากผู้ช่วย
        </h2>
        <Button variant="secondary" loading={summarize.isPending} onClick={() => summarize.mutate()}>
          สรุปตอนนี้
        </Button>
        <Button variant="secondary" aria-expanded={chatOpen} onClick={() => setChatOpen((v) => !v)}>
          {chatOpen ? 'ปิดแชท' : 'คุยกับผู้ช่วย'}
        </Button>
      </div>
      {report.isSuccess && !r && <p className="m-0 px-1 text-[15px] text-[var(--ink-soft)]">ยังไม่มีสรุป กด “สรุปตอนนี้” หรือเปิดสรุปอัตโนมัติ 12.00 น. ในหน้าตั้งค่า</p>}
      {r && (
        <>
          <p className="m-0 px-1 text-[13px] text-[var(--ink-soft)]">
            {r.day === day ? 'วันนี้' : formatDateShort(r.day)} เวลา {new Date(r.created_at).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} น.
          </p>
          <p className="m-0 whitespace-pre-wrap break-words px-1 text-[15px]">{r.summary}</p>
          {r.day === day && <OrderProposal order={r.quest_order} quests={quests} />}
          {r.day === day && <Suggestions items={r.suggestions} quests={quests} />}
        </>
      )}
      {chatOpen && <Chat quests={quests} />}
    </Glass>
  )
}
