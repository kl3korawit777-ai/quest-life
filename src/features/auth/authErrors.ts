import { FALLBACK_MESSAGE } from '../../lib/api/errors'

interface AuthErrorLike {
  code?: string
  status?: number
  name?: string
  message?: string
}

/** ข้อความไทยจาก Supabase Auth — ไม่บอกว่าอีเมลมีอยู่ในระบบหรือไม่ตอน login */
export function authErrorMessage(err: AuthErrorLike | null | undefined): string {
  if (!err) return FALLBACK_MESSAGE
  switch (err.code) {
    case 'invalid_credentials':
      return 'อีเมลหรือรหัสผ่านไม่ถูกต้อง'
    case 'signup_disabled':
      return 'ยังไม่เปิดรับสมัครสมาชิก'
    case 'user_already_exists':
    case 'email_exists':
      return 'อีเมลนี้มีบัญชีอยู่แล้ว'
    case 'weak_password':
      return 'รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร'
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit':
      return 'ลองบ่อยเกินไป รอสักครู่แล้วลองใหม่'
  }
  if (err.name === 'AuthRetryableFetchError' || err.status === 0 || err.message === 'Failed to fetch') {
    return 'เชื่อมต่อไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่'
  }
  if (err.status && err.status >= 500) return 'บริการยังไม่พร้อม ลองใหม่อีกครั้ง'
  return FALLBACK_MESSAGE
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export type LoginValidation = { error: string; field: 'email' | 'pw' } | null

/** ตรวจฟอร์มฝั่ง client ตามข้อความใน Login.dc.html */
export function validateLoginForm(input: { mode: 'login' | 'signup'; email: string; password: string }): LoginValidation {
  if (!EMAIL_RE.test(input.email.trim())) return { error: 'กรอกอีเมลให้ครบ เช่น name@gmail.com', field: 'email' }
  if (input.mode === 'signup' && input.password.length < 8) {
    return { error: 'รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร', field: 'pw' }
  }
  if (!input.password) return { error: 'กรอกรหัสผ่านก่อนเข้าสู่ระบบ', field: 'pw' }
  return null
}
