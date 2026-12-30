import { Button, Glass, Switch, useToast } from '../../components/ui'
import { errorMessage } from '../../lib/api/errors'
import { useAiPref } from '../ai/useAi'
import { useGmailToken } from './useInbox'

const GUIDE_URL = 'https://github.com/kl3korawit777-ai/quest-life/blob/main/docs/gmail-apps-script.md'

export function InboxSection() {
  const toast = useToast()
  const fail = (code: string | undefined) => toast.show(errorMessage(code), 'error')
  const { query, create, revoke } = useGmailToken(fail)
  const pref = useAiPref('mail', fail)
  const connected = query.data

  return (
    <Glass as="section" aria-labelledby="inbox-set-h" className="flex flex-col gap-3 p-6">
      <h2 id="inbox-set-h" className="m-0 text-xl font-bold">
        กล่องจดหมาย
      </h2>
      <p className="m-0 text-[15px]">
        {connected
          ? connected.last_used_at
            ? `ได้รับข้อมูลล่าสุด ${new Date(connected.last_used_at).toLocaleString('th-TH')}`
            : 'สร้าง token แล้ว ยังไม่ได้รับข้อมูล'
          : 'ยังไม่ได้เชื่อม Gmail'}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" loading={create.isPending} disabled={!query.isSuccess} onClick={() => create.mutate()}>
          {connected ? 'สร้าง token ใหม่' : 'สร้าง token'}
        </Button>
        {connected && (
          <Button variant="secondary" loading={revoke.isPending} className="text-[var(--danger)]" onClick={() => revoke.mutate()}>
            เพิกถอน token
          </Button>
        )}
      </div>
      {create.data && (
        <div className="flex flex-col gap-2">
          <label htmlFor="gmail-token" className="text-sm font-semibold">
            token (แสดงครั้งเดียว ห้ามส่งให้ใคร)
          </label>
          <input id="gmail-token" className="field num" readOnly value={create.data} onFocus={(e) => e.target.select()} />
          <Button variant="secondary" onClick={() => void navigator.clipboard.writeText(create.data).then(() => toast.show('คัดลอกแล้ว'))}>
            คัดลอก token
          </Button>
        </div>
      )}
      <p className="m-0 text-[13px] text-[var(--ink-soft)]">
        วิธีติดตั้งสคริปต์ในบัญชี Google:{' '}
        <a href={GUIDE_URL} target="_blank" rel="noopener noreferrer">
          เปิดคู่มือ
        </a>
      </p>
      <div className="flex items-center gap-3">
        <span className="flex-1 text-[15px]">ให้ Stella สรุปอีเมล</span>
        <Switch checked={pref.query.data ?? false} aria-label="ให้ Stella สรุปอีเมล" disabled={!pref.query.isSuccess || pref.save.isPending} onChange={(v) => pref.save.mutate(v)} />
      </div>
      <p className="m-0 text-[13px] text-[var(--ink-soft)]">เมื่อเปิด ผู้ส่ง หัวข้อ และเนื้อความช่วงต้น (ตัดลิงก์และรหัสออกแล้ว) จะถูกส่งให้ Anthropic ตอนสรุป</p>
    </Glass>
  )
}
