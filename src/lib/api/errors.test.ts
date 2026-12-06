import { describe, expect, it } from 'vitest'
import { errorMessage, FALLBACK_MESSAGE, isSilentRefetch, RPC_ERROR_CODES } from './errors'

describe('errorMessage', () => {
  it('มีข้อความไทยเฉพาะตัวครบทุกรหัสใน docs/backend.md §5.0', () => {
    for (const code of RPC_ERROR_CODES) {
      const msg = errorMessage(code)
      expect(msg, code).not.toBe(FALLBACK_MESSAGE)
      expect(msg, code).toMatch(/[฀-๿]/)
    }
  })
  it('รหัส Postgres: 23505 ชื่อซ้ำ, 23503 อ้างอิงไม่ถูกต้อง, 23514 ข้อมูลไม่ถูกต้อง', () => {
    expect(errorMessage('23505')).toBe('ชื่อซ้ำ ใช้ชื่ออื่น')
    expect(errorMessage('23503')).toBe('ข้อมูลอ้างอิงไม่ถูกต้อง')
    expect(errorMessage('23514')).toContain('ข้อมูลไม่ถูกต้อง')
  })
  it('รหัสที่ไม่รู้จัก/ว่าง → ข้อความทั่วไป', () => {
    expect(errorMessage('whatever')).toBe(FALLBACK_MESSAGE)
    expect(errorMessage(undefined)).toBe(FALLBACK_MESSAGE)
    expect(FALLBACK_MESSAGE).toBe('มีบางอย่างผิดพลาด ลองใหม่อีกครั้ง')
  })
  it('insufficient_coins บอกว่าขาดอีกเท่าไร', () => {
    expect(errorMessage('insufficient_coins', { balance: 40, cost: 100 })).toBe('Coins ไม่พอ ขาดอีก 60')
  })
  it('already_completed / not_completed → refetch เงียบ ๆ', () => {
    expect(isSilentRefetch('already_completed')).toBe(true)
    expect(isSilentRefetch('not_completed')).toBe(true)
    expect(isSilentRefetch('not_found')).toBe(false)
  })
})
