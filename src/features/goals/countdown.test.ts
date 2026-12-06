import { describe, expect, it } from 'vitest'
import { countdown, dayNumber } from './countdown'

describe('countdown', () => {
  it('ไม่กำหนดวัน', () => {
    expect(countdown('2026-12-06', null)).toEqual({ text: 'ไม่กำหนดวัน', tone: 'none', days: null })
  })
  it('วันนี้', () => {
    expect(countdown('2026-12-06', '2026-12-06')).toMatchObject({ text: 'ครบกำหนดวันนี้', tone: 'today', days: 0 })
  })
  it('เลยกำหนด', () => {
    expect(countdown('2026-12-06', '2026-12-04')).toMatchObject({ text: 'เลยกำหนด 2 วัน', tone: 'late', days: -2 })
  })
  it('≤ 7 วัน = soon, > 7 = ok', () => {
    expect(countdown('2026-12-06', '2026-12-13')).toMatchObject({ text: 'อีก 7 วัน', tone: 'soon' })
    expect(countdown('2026-12-06', '2026-12-14')).toMatchObject({ text: 'อีก 8 วัน', tone: 'ok' })
  })
  it('ข้ามเดือนและข้ามปี', () => {
    expect(countdown('2026-12-30', '2027-01-02').days).toBe(3)
    expect(countdown('2027-01-02', '2026-12-30').days).toBe(-3)
    expect(countdown('2026-11-28', '2026-12-05').days).toBe(7)
  })
  it('ปีอธิกสุรทิน', () => {
    expect(dayNumber('2028-03-01') - dayNumber('2028-02-28')).toBe(2)
    expect(dayNumber('2027-03-01') - dayNumber('2027-02-28')).toBe(1)
  })
})
