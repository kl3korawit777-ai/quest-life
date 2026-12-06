import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { supabase, isConfigured } from '../lib/supabase'
import { useAuth } from '../lib/auth'

export default function Login() {
  const { session } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (session) return <Navigate to="/" replace />

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError(null)
    const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (err) {
      // ข้อความทั่วไป ไม่บอกว่าอีเมลมีอยู่ในระบบหรือไม่
      setError(err.status && err.status >= 500 || err.message === 'Failed to fetch'
        ? 'บริการยังไม่พร้อม ลองใหม่อีกครั้ง'
        : 'อีเมลหรือรหัสผ่านไม่ถูกต้อง')
    }
    setBusy(false)
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 px-6">
      <header className="text-center">
        <h1 className="text-3xl font-bold">Quest Life</h1>
        <p className="mt-1 text-sm text-slate-500">เข้าสู่ระบบเพื่อดูงานและเควสของคุณ</p>
      </header>

      {!isConfigured && (
        <p role="alert" className="rounded-lg bg-amber-100 p-3 text-sm text-amber-900">
          ยังไม่ได้ตั้งค่า Supabase — สร้างไฟล์ <code>.env</code> จาก <code>.env.example</code>
        </p>
      )}

      <form onSubmit={onSubmit} className="flex flex-col gap-3">
        <label className="flex flex-col gap-1 text-sm">
          อีเมล
          <input
            type="email" required autoComplete="email" value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-base"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          รหัสผ่าน
          <input
            type="password" required autoComplete="current-password" value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-base"
          />
        </label>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <button
          type="submit" disabled={busy || !isConfigured}
          className="rounded-lg bg-blue-500 px-4 py-2 font-medium text-white disabled:opacity-50"
        >
          {busy ? 'กำลังเข้าสู่ระบบ…' : 'เข้าสู่ระบบ'}
        </button>
      </form>
    </main>
  )
}
