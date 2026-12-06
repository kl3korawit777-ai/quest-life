import { describe, expect, it } from 'vitest'
import { fmtHours, prevChangeText } from './useStats'

describe('stats helpers', () => {
  it('fmtHours ปัดทศนิยม 1 ตำแหน่ง', () => {
    expect(fmtHours(1.58)).toBe('1.6')
    expect(fmtHours(2)).toBe('2')
    expect(fmtHours(0)).toBe('0')
  })
  it('prevChangeText', () => {
    expect(prevChangeText(12, 'last7')).toBe('+12% จากสัปดาห์ก่อน')
    expect(prevChangeText(-5, 'last30')).toBe('-5% จาก 30 วันก่อน')
    expect(prevChangeText(null, 'year')).toBe('ยังไม่มีช่วงก่อนให้เทียบ')
  })
})
