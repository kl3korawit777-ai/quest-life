import { useNavigate } from 'react-router-dom'
import { Button, useToast } from '../../components/ui'
import { errorMessage } from '../../lib/api/errors'
import { formatDateShort } from '../../lib/format'
import type { TodayQuest } from '../today/useToday'
import { orderDiffers } from './order'
import { useAiReport, useApplyOrder, useSummarize, type Suggestion } from './useAi'

const ACTION_LABEL = { add: 'เพิ่มเควส', pause: 'ปิดเควส', adjust: 'ปรับเควส' } as const

export function Suggestions({ items, quests }: { items: Suggestion[]; quests: TodayQuest[] }) {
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

export function OrderProposal({ order, quests }: { order: string[]; quests: TodayQuest[] }) {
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

/** รายงานสรุปล่าสุด (อยู่ในกล่องจดหมาย) */
export function StellaReport({ day, quests }: { day: string; quests: TodayQuest[] }) {
  const toast = useToast()
  const report = useAiReport()
  const summarize = useSummarize((code) => toast.show(errorMessage(code), 'error'))
  const r = report.data

  return (
    <section aria-labelledby="ai-h" className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <h3 id="ai-h" className="m-0 flex-1 text-base font-bold">
          รายงานจาก Stella
        </h3>
        <Button variant="secondary" loading={summarize.isPending} onClick={() => summarize.mutate()}>
          สรุปตอนนี้
        </Button>
      </div>
      {report.isSuccess && !r && <p className="m-0 text-[15px] text-[var(--ink-soft)]">ยังไม่มีสรุป กด “สรุปตอนนี้” หรือเปิดสรุปอัตโนมัติ 12.00 น. ในหน้าตั้งค่า</p>}
      {r && (
        <>
          <p className="m-0 text-[13px] text-[var(--ink-soft)]">
            {r.day === day ? 'วันนี้' : formatDateShort(r.day)} เวลา {new Date(r.created_at).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} น.
          </p>
          <p className="m-0 whitespace-pre-wrap break-words text-[15px]">{r.summary}</p>
          {r.day === day && <OrderProposal order={r.quest_order} quests={quests} />}
          {r.day === day && <Suggestions items={r.suggestions} quests={quests} />}
        </>
      )}
    </section>
  )
}
