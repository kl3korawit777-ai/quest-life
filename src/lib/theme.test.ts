import { describe, expect, it } from 'vitest'
import { clampGlass, glassAlphaFor, normalizeAccent, parseThemeSettings, resolveTheme } from './theme'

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
  it('normalizeAccent: สีนอกชุด → สีเริ่มต้น', () => {
    expect(normalizeAccent('#3B82F6')).toBe('#24726D')
    expect(normalizeAccent('#7a4fb0')).toBe('#7A4FB0')
  })
  it('parseThemeSettings ทนค่าแปลก', () => {
    expect(parseThemeSettings({ theme: 'x' as never }).theme).toBe('light')
    expect(parseThemeSettings(null).accent).toBe('#24726D')
  })
})
