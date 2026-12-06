import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'

export default function Home() {
  const { session } = useAuth()
  const [name, setName] = useState<string | null>(null)

  // ดึง profile ของตัวเอง (RLS: เห็นได้เฉพาะแถวของตัวเอง)
  useEffect(() => {
    let active = true
    supabase
      .from('profiles')
      .select('display_name')
      .maybeSingle()
      .then(({ data }) => {
        if (active) setName(data?.display_name ?? null)
      })
    return () => { active = false }
  }, [session?.user.id])

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col gap-4 px-6 py-10">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Quest Life</h1>
        <button
          onClick={() => supabase.auth.signOut()}
          className="rounded-lg border border-slate-300 px-3 py-1 text-sm"
        >
          ออกจากระบบ
        </button>
      </header>
      <p className="text-slate-600">สวัสดี{name ? ` ${name}` : ''} 👋</p>
      <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
        หน้า Home ว่าง — Phase 1 จะเพิ่มงานและ Coins
      </p>
    </main>
  )
}
