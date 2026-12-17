import { describe, expect, it } from 'vitest'
import { displayHost, normalizeUrl } from './url'

describe('normalizeUrl', () => {
  it('เติม https:// และ trim', () => {
    expect(normalizeUrl('  me.github.io/port/ ')).toEqual({ ok: true, url: 'https://me.github.io/port/' })
  })
  it('รับ https ตามเดิม และปรับ scheme เป็นตัวเล็ก', () => {
    expect(normalizeUrl('HTTPS://example.com/x')).toEqual({ ok: true, url: 'https://example.com/x' })
  })
  it('ปฏิเสธ http และ scheme อื่น', () => {
    for (const bad of ['http://example.com', 'javascript:alert(1)', 'data:text/html,x']) {
      expect(normalizeUrl(bad)).toEqual({ ok: false, message: 'ใช้ได้เฉพาะลิงก์ https://' })
    }
  })
  it('ปฏิเสธว่าง ช่องว่าง อ่านไม่ได้ และยาวเกิน', () => {
    expect(normalizeUrl('').ok).toBe(false)
    expect(normalizeUrl('https://exa mple.com').ok).toBe(false)
    expect(normalizeUrl('https://').ok).toBe(false)
    expect(normalizeUrl('abc').ok).toBe(false)
    expect(normalizeUrl(`https://a.co/${'a'.repeat(300)}`).ok).toBe(false)
  })
})

describe('displayHost', () => {
  it('ตัด scheme และ / ท้าย', () => {
    expect(displayHost('https://me.github.io/port/')).toBe('me.github.io/port')
    expect(displayHost('https://example.com/')).toBe('example.com')
  })
  it('ตัดให้สั้น', () => {
    expect(displayHost(`https://example.com/${'a'.repeat(100)}`)).toHaveLength(40)
  })
})
