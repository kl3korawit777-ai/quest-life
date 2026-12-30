import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button, Icon } from '../../components/ui'
import { errorMessage } from '../../lib/api/errors'
import { queryKeys } from '../../lib/api/queries'
import { supabase } from '../../lib/supabase'
import type { TodayData, TodayQuest } from '../today/useToday'
import { OrderProposal, Suggestions } from './StellaReport'
import { StellaFace, type StellaMood } from './StellaFace'
import { callAi, type ChatMessage, type Suggestion } from './useAi'

interface Turn extends ChatMessage {
  order?: string[]
  suggestions?: Suggestion[]
}

function Chat({ quests, onBusy }: { quests: TodayQuest[]; onBusy: (busy: boolean) => void }) {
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
    onBusy(true)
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
    onBusy(false)
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div aria-live="polite" className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
        {turns.map((t, i) => (
          <div key={i} className={t.role === 'user' ? 'self-end max-w-[85%]' : 'flex flex-col gap-2'}>
            <p className={`m-0 whitespace-pre-wrap break-words text-[15px] ${t.role === 'user' ? 'pane rounded-[14px] px-3 py-2' : ''}`}>
              <span className="sr-only">{t.role === 'user' ? 'คุณ: ' : 'Stella: '}</span>
              {t.content}
            </p>
            {t.order && <OrderProposal order={t.order} quests={quests} />}
            {t.suggestions && <Suggestions items={t.suggestions} quests={quests} />}
          </div>
        ))}
        {!turns.length && <p className="m-0 text-[15px]">สวัสดี ฉันชื่อ Stella ถามเรื่องเควส งาน หรือให้ช่วยเรียงลำดับได้เลย</p>}
        {busy && <p className="m-0 text-sm text-[var(--ink-soft)]">กำลังคิด…</p>}
      </div>
      {error && (
        <p role="alert" className="m-0 text-[13px] font-semibold text-[var(--danger)]">
          {error}
        </p>
      )}
      <form onSubmit={send} className="flex gap-2">
        <label htmlFor="ai-chat" className="sr-only">
          ข้อความถึง Stella
        </label>
        <input id="ai-chat" className="field" style={{ flex: 1, minWidth: 0 }} value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} placeholder="คุยกับ Stella" />
        <Button type="submit" loading={busy}>
          ส่ง
        </Button>
      </form>
    </div>
  )
}

/** ปุ่มดาวมุมขวาล่างทุกหน้า; แชทอยู่ต่อเมื่อปิดหรือเปลี่ยนหน้า (ไม่เก็บลงฐานข้อมูล) */
export function StellaDock() {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLElement>(null)
  const today = useQuery({
    queryKey: queryKeys.today,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_today')
      if (error) throw error
      return data as unknown as TodayData
    },
  })
  const quests = today.data?.quests ?? []
  const hour = new Date().getHours()
  const mood: StellaMood = busy ? 'think' : quests.length && quests.every((q) => q.completed) ? 'happy' : hour >= 22 || hour < 5 ? 'rest' : 'idle'

  useEffect(() => {
    if (open) panel.current?.querySelector('input')?.focus()
  }, [open])

  function close() {
    setOpen(false)
    button.current?.focus()
  }

  return (
    <>
      <section
        ref={panel}
        id="stella-panel"
        role="dialog"
        aria-labelledby="stella-h"
        hidden={!open}
        onKeyDown={(e) => e.key === 'Escape' && close()}
        className="stella-panel glass fixed bottom-[96px] right-3 z-40 box-border h-[min(560px,calc(100dvh-112px))] w-[min(390px,calc(100vw-24px))] rounded-[24px] p-4 sm:right-5"
      >
        <div className="flex h-full flex-col gap-3">
          <header className="flex items-center gap-3">
            <StellaFace mood={mood} size={44} />
            <h2 id="stella-h" className="m-0 flex-1 text-xl font-bold">
              Stella
            </h2>
            <button type="button" onClick={close} aria-label="ปิดแชท Stella" className="press grid h-11 w-11 place-items-center rounded-[14px] border-0 bg-transparent p-0 text-[var(--ink-soft)]">
              <Icon name="close" size={20} />
            </button>
          </header>
          <Chat quests={quests} onBusy={setBusy} />
        </div>
      </section>
      <button
        ref={button}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="stella-panel"
        aria-label={open ? 'ปิด Stella' : 'คุยกับ Stella'}
        className="press fixed bottom-4 right-3 z-40 grid h-[68px] w-[68px] place-items-center rounded-full border-0 bg-transparent p-0 drop-shadow-lg sm:right-5"
      >
        <StellaFace mood={mood} size={68} />
      </button>
    </>
  )
}
