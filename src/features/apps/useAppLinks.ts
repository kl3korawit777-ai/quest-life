import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'

export const APP_ICONS = [
  { key: 'globe', label: 'ลูกโลก' },
  { key: 'chart', label: 'กราฟ' },
  { key: 'card', label: 'บัตร' },
  { key: 'book', label: 'หนังสือ' },
  { key: 'flask', label: 'ขวดทดลอง' },
  { key: 'code', label: 'โค้ด' },
  { key: 'star', label: 'ดาว' },
  { key: 'heart', label: 'หัวใจ' },
] as const

export type AppIconKey = (typeof APP_ICONS)[number]['key']

export interface AppLink {
  id: string
  title: string
  url: string
  icon_key: AppIconKey
  color: string
  sort_order: number
}

export type AppLinkInput = Pick<AppLink, 'title' | 'url' | 'icon_key' | 'color'>

export const appLinksKey = ['app-links'] as const

export function useAppLinks() {
  return useQuery({
    queryKey: appLinksKey,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('app_links')
        .select('id, title, url, icon_key, color, sort_order')
        .order('sort_order')
        .order('created_at')
      if (error) throw error
      return data as AppLink[]
    },
  })
}

/** สลับตำแหน่งแถว i กับแถวข้าง ๆ แล้วคืนเฉพาะแถวที่ sort_order ต้องเปลี่ยน */
export function reorder(list: readonly AppLink[], i: number, dir: -1 | 1): { id: string; sort_order: number }[] {
  const j = i + dir
  if (i < 0 || j < 0 || i >= list.length || j >= list.length) return []
  const next = [...list]
  ;[next[i], next[j]] = [next[j], next[i]]
  // เขียนลำดับตามตำแหน่งใหม่ (กันกรณี sort_order เดิมซ้ำกันแล้วสลับไม่ขยับ)
  return next.flatMap((row, pos) => (row.sort_order === pos ? [] : [{ id: row.id, sort_order: pos }]))
}

export function useAppLinkMutations() {
  const queryClient = useQueryClient()
  // refetch ทั้งตอนสำเร็จและพลาด (เลื่อนลำดับอาจบันทึกได้แค่บางแถว)
  const onSettled = () => queryClient.invalidateQueries({ queryKey: appLinksKey })

  const add = useMutation({
    mutationFn: async (row: AppLinkInput & { sort_order: number }) => {
      const { error } = await supabase.from('app_links').insert(row)
      if (error) throw error
    },
    onSettled,
  })
  const update = useMutation({
    mutationFn: async ({ id, ...patch }: AppLinkInput & { id: string }) => {
      const { error } = await supabase.from('app_links').update(patch).eq('id', id)
      if (error) throw error
    },
    onSettled,
  })
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('app_links').delete().eq('id', id)
      if (error) throw error
    },
    onSettled,
  })
  const move = useMutation({
    mutationFn: async (changes: { id: string; sort_order: number }[]) => {
      for (const c of changes) {
        const { error } = await supabase.from('app_links').update({ sort_order: c.sort_order }).eq('id', c.id)
        if (error) throw error
      }
    },
    onSettled,
  })
  return { add, update, remove, move }
}

/** errorMessage รับรหัส: trigger ส่งรหัสใน message, CRUD ตรงส่งรหัส Postgres ใน code */
export function linkErrorCode(e: unknown): string | undefined {
  const err = e as { code?: string; message?: string } | null
  return err?.message === 'links_full' ? 'links_full' : err?.code
}
