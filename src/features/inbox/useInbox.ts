import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'

export interface MailItem {
  thread_id: string
  sender: string
  subject: string
  sent_at: string
}

const mailKey = ['inbox', 'mail'] as const
const tokenKey = ['inbox', 'token'] as const

export function useMail() {
  return useQuery({
    queryKey: mailKey,
    queryFn: async () => {
      const { data, error } = await supabase.from('mail_items').select('thread_id, sender, subject, sent_at').order('sent_at', { ascending: false })
      if (error) throw error
      return data as MailItem[]
    },
  })
}

export function useGmailToken(onError: (code: string | undefined) => void) {
  const queryClient = useQueryClient()
  const onSettled = () => queryClient.invalidateQueries({ queryKey: ['inbox'] })
  const query = useQuery({
    queryKey: tokenKey,
    queryFn: async () => {
      const { data, error } = await supabase.from('ingest_tokens').select('created_at, last_used_at').eq('source', 'gmail').maybeSingle()
      if (error) throw error
      return data as { created_at: string; last_used_at: string | null } | null
    },
  })
  const create = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc('create_ingest_token', { p_source: 'gmail' })
      if (error) throw error
      return data as string
    },
    onError: (e) => onError((e as { code?: string }).code),
    onSettled,
  })
  // เพิกถอน = ลบ token และรายการที่เคยส่งมา
  const revoke = useMutation({
    mutationFn: async () => {
      const a = await supabase.from('ingest_tokens').delete().eq('source', 'gmail')
      if (a.error) throw a.error
      const b = await supabase.from('mail_items').delete().not('thread_id', 'is', null)
      if (b.error) throw b.error
    },
    onSuccess: () => create.reset(),
    onError: (e) => onError((e as { code?: string }).code),
    onSettled,
  })
  return { query, create, revoke }
}
