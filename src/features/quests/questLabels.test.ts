import { describe, expect, it } from 'vitest'
import { goalText, scheduleText } from './questLabels'

describe('questLabels', () => {
  it('scheduleText', () => {
    expect(scheduleText({ kind: 'daily' })).toBe('ทุกวัน')
    expect(scheduleText({ kind: 'times_per_week', n: 3 })).toBe('3 ครั้งต่อสัปดาห์')
    expect(scheduleText({ kind: 'days', weekdays: [1, 2, 3, 4, 5] })).toBe('จันทร์ถึงศุกร์')
    expect(scheduleText({ kind: 'days', weekdays: [5, 1] })).toBe('จ ศ')
  })
  it('goalText', () => {
    expect(goalText('check', 1)).toBe('ติ๊กว่าทำแล้ว')
    expect(goalText('count', 5)).toBe('5 ครั้ง')
    expect(goalText('minutes', 120)).toBe('120 นาที')
  })
})
