import { describe, expect, it } from 'vitest'
import { redact } from './redact'

describe('redact', () => {
  it('ตัดลิงก์ อีเมล และรหัส แต่เว้นปี', () => {
    const out = redact('รหัส123456 หรือ 123 456 ดู https://a.test/x?t=1 ติดต่อ a@b.com ส่งก่อน 5 มกราคม 2569', 600)
    expect(out).toBe('รหัส[ตัวเลข] หรือ [ตัวเลข] ดู [ลิงก์] ติดต่อ [อีเมล] ส่งก่อน 5 มกราคม 2569')
  })
  it('จำกัดความยาว', () => {
    expect(redact('ก'.repeat(900), 600)).toHaveLength(600)
  })
})
