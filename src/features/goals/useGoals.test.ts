import { describe, expect, it } from 'vitest'
import { byDue, type Goal } from './useGoals'

const g = (id: string, due: string | null, created = '2026-01-01T00:00:00Z'): Goal => ({
  id, title: id, horizon: 'short', due_date: due, bonus_coins: 0, done_at: null, created_at: created,
})

describe('byDue', () => {
  it('ใกล้กำหนดก่อน ไม่กำหนดวันท้ายสุด', () => {
    const sorted = [g('none', null), g('late', '2026-12-31'), g('soon', '2026-12-04')].sort(byDue).map((x) => x.id)
    expect(sorted).toEqual(['soon', 'late', 'none'])
  })
  it('วันเท่ากัน = สร้างก่อนมาก่อน', () => {
    const sorted = [g('b', '2026-12-04', '2026-02-01T00:00:00Z'), g('a', '2026-12-04', '2026-01-01T00:00:00Z')].sort(byDue).map((x) => x.id)
    expect(sorted).toEqual(['a', 'b'])
  })
})
