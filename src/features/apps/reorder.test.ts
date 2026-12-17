import { describe, expect, it, vi } from 'vitest'
import { linkErrorCode, reorder, type AppLink } from './useAppLinks'

vi.mock('../../lib/supabase', () => ({ supabase: {} }))

const row = (id: string, sort_order: number): AppLink => ({ id, title: id, url: 'https://a.co', icon_key: 'globe', color: '#000000', sort_order })

describe('reorder', () => {
  const list = [row('a', 0), row('b', 1), row('c', 2)]
  it('สลับกับแถวข้าง ๆ', () => {
    expect(reorder(list, 1, -1)).toEqual([{ id: 'b', sort_order: 0 }, { id: 'a', sort_order: 1 }])
  })
  it('ขอบรายการไม่ทำอะไร', () => {
    expect(reorder(list, 0, -1)).toEqual([])
    expect(reorder(list, 2, 1)).toEqual([])
  })
  it('sort_order ซ้ำก็ยังขยับได้', () => {
    expect(reorder([row('a', 0), row('b', 0)], 0, 1)).toEqual([{ id: 'a', sort_order: 1 }])
  })
})

describe('linkErrorCode', () => {
  it('อ่านรหัสจาก trigger และจาก Postgres', () => {
    expect(linkErrorCode({ code: 'P0001', message: 'links_full' })).toBe('links_full')
    expect(linkErrorCode({ code: '23514', message: 'violates check' })).toBe('23514')
  })
})
