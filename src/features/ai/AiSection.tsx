import { Glass, Switch, useToast } from '../../components/ui'
import { errorMessage } from '../../lib/api/errors'
import { ObsidianSync } from './ObsidianSync'
import { useAiPref } from './useAi'

export function AiSection() {
  const toast = useToast()
  const { query, save } = useAiPref('daily', (code) => toast.show(errorMessage(code), 'error'))
  return (
    <Glass as="section" aria-labelledby="ai-set-h" className="flex flex-col gap-3 p-6">
      <h2 id="ai-set-h" className="m-0 text-xl font-bold">
        Stella (ผู้ช่วย AI)
      </h2>
      <div className="flex items-center gap-3">
        <span className="flex-1 text-[15px]">สรุปอัตโนมัติทุกวัน 12.00 น.</span>
        <Switch checked={query.data ?? false} aria-label="สรุปอัตโนมัติทุกวัน 12.00 น." disabled={!query.isSuccess || save.isPending} onChange={(v) => save.mutate(v)} />
      </div>
      <p className="m-0 text-[13px] text-[var(--ink-soft)]">เมื่อสรุปหรือแชท ชื่อเควส ชื่องาน และตัวเลขสถิติ (รวมตัวเลขสุขภาพถ้าเปิดไว้ในหน้าสุขภาพ) จะถูกส่งให้ Anthropic (ผู้ให้บริการ AI) เพื่อประมวลผล</p>
      <ObsidianSync />
    </Glass>
  )
}
