import { describe, expect, it } from 'vitest'
import { ACCENTS, clampGlass, contrastWithWhite, ensureContrast, glassAlphaFor, normalizeAccent, parseThemeSettings, resolveTheme } from './theme'

describe('theme', () => {
  it('resolveTheme: auto ตามเครื่อง', () => {
    expect(resolveTheme('auto', true)).toBe('dark')
    expect(resolveTheme('auto', false)).toBe('light')
    expect(resolveTheme('dark', false)).toBe('dark')
  })
  it('glassAlphaFor: มืด = alpha × 0.25', () => {
    expect(glassAlphaFor('light', 0.6)).toBe(0.6)
    expect(glassAlphaFor('dark', 0.8)).toBe(0.2)
    expect(glassAlphaFor('dark', 0.5)).toBe(0.125)
  })
  it('clampGlass จำกัด 0.25–0.80', () => {
    expect(clampGlass(0.1)).toBe(0.25)
    expect(clampGlass(0.95)).toBe(0.8)
    expect(clampGlass(NaN)).toBe(0.5)
  })
  it('normalizeAccent: ค่าเดิมของ DB / ผิดรูปแบบ → สีเริ่มต้น, สีกำหนดเองใช้ได้', () => {
    expect(normalizeAccent('#3B82F6')).toBe('#24726D')
    expect(normalizeAccent('red')).toBe('#24726D')
    expect(normalizeAccent('#7a4fb0')).toBe('#7A4FB0')
    expect(normalizeAccent('#123456')).toBe('#123456')
  })
  it('สีสำเร็จรูปทุกสีผ่าน contrast ตัวอักษรขาว ≥ 4.5', () => {
    for (const a of ACCENTS) expect(contrastWithWhite(a.hex), a.name).toBeGreaterThanOrEqual(4.5)
  })
  it('ensureContrast ทำให้สีอ่อนเข้มพอ', () => {
    expect(contrastWithWhite('#FFE89C')).toBeLessThan(4.5)
    expect(contrastWithWhite(ensureContrast('#FFE89C'))).toBeGreaterThanOrEqual(4.5)
  })
  it('parseThemeSettings ทนค่าแปลก', () => {
    expect(parseThemeSettings({ theme: 'x' as never }).theme).toBe('light')
    expect(parseThemeSettings(null).accent).toBe('#24726D')
  })
})
