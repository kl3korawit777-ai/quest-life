import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, useToast } from '../../components/ui'
import { errorMessage } from '../../lib/api/errors'
import { supabase } from '../../lib/supabase'

const GUIDE_URL = 'https://github.com/kl3korawit777-ai/quest-life/blob/main/docs/obsidian-sync.md'
const key = ['obsidian', 'token'] as const

/** token ให้สคริปต์ในคอมอ่านรายงานของ Stella ไปเก็บใน Obsidian */
export function ObsidianSync() {
  const toast = useToast()
  const queryClient = useQueryClient()
  const onError = (e: unknown) => toast.show(errorMessage((e as { code?: string }).code), 'error')
  const onSettled = () => queryClient.invalidateQueries({ queryKey: key })
  const query = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { data, error } = await supabase.from('ingest_tokens').select('last_used_at').eq('source', 'obsidian').maybeSingle()
      if (error) throw error
      return data as { last_used_at: string | null } | null
    },
  })
  const create = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc('create_ingest_token', { p_source: 'obsidian' })
      if (error) throw error
      return data as string
    },
    onError,
    onSettled,
  })
  const revoke = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('ingest_tokens').delete().eq('source', 'obsidian')
      if (error) throw error
    },
    onSuccess: () => create.reset(),
    onError,
    onSettled,
  })
  const connected = query.data

  return (
    <div className="flex flex-col gap-2">
      <h3 className="m-0 mt-1 text-base font-bold">เก็บสรุปใน Obsidian</h3>
      <p className="m-0 text-[15px]">
        {connected
          ? connected.last_used_at
            ? `ซิงก์ล่าสุด ${new Date(connected.last_used_at).toLocaleString('th-TH')}`
            : 'สร้าง token แล้ว ยังไม่ได้ซิงก์'
          : 'ยังไม่ได้เชื่อม Obsidian'}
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
          <label htmlFor="obsidian-token" className="text-sm font-semibold">
            token (แสดงครั้งเดียว ห้ามส่งให้ใคร)
          </label>
          <input id="obsidian-token" className="field num" readOnly value={create.data} onFocus={(e) => e.target.select()} />
          <Button variant="secondary" onClick={() => void navigator.clipboard.writeText(create.data).then(() => toast.show('คัดลอกแล้ว'))}>
            คัดลอก token
          </Button>
        </div>
      )}
      <p className="m-0 text-[13px] text-[var(--ink-soft)]">
        วิธีติดตั้งสคริปต์ในคอม:{' '}
        <a href={GUIDE_URL} target="_blank" rel="noopener noreferrer">
          เปิดคู่มือ
        </a>
      </p>
    </div>
  )
}
