import { describe, expect, it } from 'vitest'
import { authErrorMessage, validateLoginForm } from './authErrors'

describe('authErrorMessage', () => {
  it('map รหัส Supabase Auth เป็นข้อความไทย', () => {
    expect(authErrorMessage({ code: 'invalid_credentials' })).toBe('อีเมลหรือรหัสผ่านไม่ถูกต้อง')
    expect(authErrorMessage({ code: 'signup_disabled' })).toBe('ยังไม่เปิดรับสมัครสมาชิก')
    expect(authErrorMessage({ code: 'user_already_exists' })).toBe('อีเมลนี้มีบัญชีอยู่แล้ว')
  })
  it('เน็ตหลุด / 5xx / ไม่รู้จัก', () => {
    expect(authErrorMessage({ name: 'AuthRetryableFetchError', status: 0 })).toContain('เชื่อมต่อไม่ได้')
    expect(authErrorMessage({ status: 503 })).toContain('บริการยังไม่พร้อม')
    expect(authErrorMessage({ code: 'x' })).toBe('มีบางอย่างผิดพลาด ลองใหม่อีกครั้ง')
  })
})

describe('validateLoginForm', () => {
  it('อีเมลผิดรูปแบบ', () => {
    expect(validateLoginForm({ mode: 'login', email: 'abc', password: 'x' })).toMatchObject({ field: 'email' })
  })
  it('สมัคร: รหัสผ่าน < 8 ตัว', () => {
    expect(validateLoginForm({ mode: 'signup', email: 'a@b.co', password: '1234567' })).toMatchObject({ field: 'pw' })
    expect(validateLoginForm({ mode: 'signup', email: 'a@b.co', password: '12345678' })).toBeNull()
  })
  it('เข้าสู่ระบบ: รหัสผ่านว่าง / ผ่าน', () => {
    expect(validateLoginForm({ mode: 'login', email: 'a@b.co', password: '' })).toMatchObject({ field: 'pw' })
    expect(validateLoginForm({ mode: 'login', email: 'a@b.co', password: 'x' })).toBeNull()
  })
})
