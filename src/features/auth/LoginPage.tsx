import { useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useAuth } from './AuthProvider'
import { authErrorMessage, validateLoginForm } from './authErrors'
import { supabase, isConfigured } from '../../lib/supabase'
import { Button, Field, Glass, Icon, IconButton, Logo, Segmented } from '../../components/ui'

type Mode = 'login' | 'signup'

const MODES = [
  { value: 'login', label: 'เข้าสู่ระบบ' },
  { value: 'signup', label: 'สมัครสมาชิก' },
] as const

export function LoginPage() {
  const { session } = useAuth()
  const [mode, setMode] = useState<Mode>('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [badField, setBadField] = useState<'email' | 'pw' | null>(null)
  const [busy, setBusy] = useState(false)
  const [welcomeName, setWelcomeName] = useState<string | null>(null)

  // login แล้ว → หน้าวันนี้ (ยกเว้นกำลังโชว์ข้อความต้อนรับหลังสมัคร)
  if (session && welcomeName === null) return <Navigate to="/" replace />

  const signup = mode === 'signup'

  function reset(next?: Mode) {
    if (next) setMode(next)
    setError(null)
    setBadField(null)
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const invalid = validateLoginForm({ mode, email, password })
    if (invalid) {
      setError(invalid.error)
      setBadField(invalid.field)
      return
    }
    setBusy(true)
    setError(null)
    setBadField(null)
    try {
      if (signup) {
        const { data, error: err } = await supabase.auth.signUp({ email: email.trim(), password })
        if (err) {
          setError(authErrorMessage(err))
          return
        }
        const display = name.trim()
        if (data.session && display) {
          // ชื่อที่แสดง: แก้ได้เฉพาะ display_name ของตัวเอง (RLS + column GRANT); พลาดก็ไม่เป็นไร ใช้ชื่อจากอีเมลต่อ
          await supabase.from('profiles').update({ display_name: display.slice(0, 40) }).eq('user_id', data.session.user.id)
        }
        setWelcomeName(display || 'นักผจญภัย')
      } else {
        const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
        if (err) setError(authErrorMessage(err))
      }
    } catch (err) {
      setError(authErrorMessage(err as Error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="relative box-border flex min-h-screen items-center justify-center overflow-hidden px-5 py-10"
      style={{ background: 'linear-gradient(180deg, #C3CCE4 0%, #E7E4EF 100%)' }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute rounded-full"
        style={{
          left: '50%', bottom: -380, width: 760, height: 760, marginLeft: -380,
          background: 'radial-gradient(circle, rgba(255,190,105,0.55) 0%, rgba(255,214,150,0.22) 40%, rgba(255,214,150,0) 68%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute rounded-full"
        style={{
          left: -200, top: -200, width: 620, height: 520,
          background: 'radial-gradient(closest-side, rgba(91,111,209,0.25), rgba(91,111,209,0))',
        }}
      />

      <Glass as="main" radius={32} className="relative box-border flex w-full max-w-[440px] flex-col gap-5 p-8">
        <div className="flex flex-col items-center gap-2.5 text-center">
          <Logo size={56} />
          <h1 className="m-0 text-[32px] font-bold tracking-tight">Quest Life</h1>
          <p className="m-0 max-w-[320px] text-[15px] leading-relaxed text-[var(--ink-soft)]">
            ทำเควสให้ครบ เก็บ Coins แล้วแลกรางวัลที่คุณตั้งเอง
          </p>
        </div>

        {!isConfigured && (
          <p role="alert" className="m-0 rounded-xl bg-amber-100 px-3.5 py-2.5 text-sm font-semibold text-amber-900">
            ยังไม่ได้ตั้งค่า Supabase — สร้างไฟล์ .env.local จาก .env.example
          </p>
        )}

        <Segmented aria-label="เลือกแบบฟอร์ม" options={MODES} value={mode} onChange={(m) => reset(m)} />

        {welcomeName === null ? (
          <form onSubmit={(e) => void onSubmit(e)} noValidate className="flex flex-col gap-3.5">
            {signup && (
              <Field label="ชื่อที่แสดง" value={name} onChange={(e) => setName(e.target.value)} autoComplete="nickname" maxLength={40} />
            )}
            <Field
              label="อีเมล"
              type="email"
              value={email}
              onChange={(e) => { setEmail(e.target.value); reset() }}
              autoComplete="email"
              error={null}
              aria-invalid={badField === 'email' || undefined}
              style={badField === 'email' ? { borderColor: '#b04a4a' } : undefined}
            />
            <Field
              label="รหัสผ่าน"
              type={showPw ? 'text' : 'password'}
              value={password}
              onChange={(e) => { setPassword(e.target.value); reset() }}
              autoComplete={signup ? 'new-password' : 'current-password'}
              hint={signup ? 'อย่างน้อย 8 ตัวอักษร' : undefined}
              aria-invalid={badField === 'pw' || undefined}
              style={badField === 'pw' ? { borderColor: '#b04a4a' } : undefined}
              trailing={
                <IconButton
                  aria-label={showPw ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                  aria-pressed={showPw}
                  onClick={() => setShowPw((v) => !v)}
                >
                  <Icon name={showPw ? 'eyeOff' : 'eye'} size={20} />
                </IconButton>
              }
            />
            {error && (
              <p role="alert" className="m-0 rounded-xl bg-[var(--danger-bg)] px-3.5 py-2.5 text-sm font-semibold text-[#7e3131]">
                {error}
              </p>
            )}
            <Button type="submit" loading={busy} disabled={!isConfigured} className="h-[50px] rounded-2xl text-base">
              {signup ? 'สร้างบัญชี' : 'เข้าสู่ระบบ'}
            </Button>
          </form>
        ) : (
          <div role="status" className="flex flex-col items-center gap-3.5 text-center">
            <p className="m-0 text-base leading-relaxed">
              สร้างบัญชีแล้ว ยินดีต้อนรับ {welcomeName} เริ่มสร้างเควสแรกได้เลย
            </p>
            <Link
              to="/"
              replace
              className="press flex h-[50px] w-full items-center justify-center rounded-2xl bg-[var(--accent)] text-base font-semibold text-white no-underline"
            >
              ไปหน้าวันนี้
            </Link>
          </div>
        )}

        <p className="m-0 text-center text-[13px] leading-relaxed text-[var(--ink-soft)]">
          ใช้บัญชีเดียวกันได้ทั้งมือถือ iPad และคอม ข้อมูลจะตรงกันทุกเครื่อง
        </p>
      </Glass>
    </div>
  )
}
