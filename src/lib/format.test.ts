import { describe, expect, it } from 'vitest'
import { formatClock, formatDateShort, formatDayLong, formatMinutes, formatMonthYear } from './format'

describe('format', () => {
  it('วันที่ยาว: อาทิตย์ 6 ธันวาคม', () => {
    expect(formatDayLong('2026-12-06')).toBe('อาทิตย์ 6 ธันวาคม')
    expect(formatDayLong('2026-12-07')).toBe('จันทร์ 7 ธันวาคม')
  })
  it('วันที่สั้น พ.ศ.: 20 ธ.ค. 2569', () => {
    expect(formatDateShort('2026-12-20')).toBe('20 ธ.ค. 2569')
    expect(formatDateShort('2027-01-01')).toBe('1 ม.ค. 2570')
  })
  it('เดือนและปี พ.ศ.', () => {
    expect(formatMonthYear(2026, 12)).toBe('ธันวาคม 2569')
  })
  it('นาที → ชม./นาที', () => {
    expect(formatMinutes(0)).toBe('0 นาที')
    expect(formatMinutes(45)).toBe('45 นาที')
    expect(formatMinutes(90)).toBe('1 ชม. 30 นาที')
    expect(formatMinutes(120)).toBe('2 ชม.')
  })
  it('นาฬิกาจับเวลา', () => {
    expect(formatClock(0)).toBe('00:00:00')
    expect(formatClock(3725)).toBe('01:02:05')
  })
  it('วันที่ผิดรูปแบบโยน error', () => {
    expect(() => formatDayLong('nope')).toThrow()
  })
})
