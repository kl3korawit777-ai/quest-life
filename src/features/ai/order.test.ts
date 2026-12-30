import { describe, expect, it } from 'vitest'
import { applyOrder, orderDiffers } from './order'

const rows = (...ids: string[]) => ids.map((id, i) => ({ id, sort_order: i }))

describe('applyOrder', () => {
  it('สลับเฉพาะเควสที่ระบุ ตัวอื่นอยู่ที่เดิม', () => {
    expect(applyOrder(rows('a', 'x', 'b', 'c'), ['c', 'a', 'b'])).toEqual([
      { id: 'c', sort_order: 0 },
      { id: 'a', sort_order: 2 },
      { id: 'b', sort_order: 3 },
    ])
  })
  it('ลำดับเดิมไม่มีอะไรเปลี่ยน; sort_order ซ้ำถูกเรียงเลขใหม่', () => {
    expect(applyOrder(rows('a', 'b'), ['a', 'b'])).toEqual([])
    expect(applyOrder([{ id: 'a', sort_order: 0 }, { id: 'b', sort_order: 0 }], ['b', 'a'])).toEqual([{ id: 'a', sort_order: 1 }])
  })
})

describe('orderDiffers', () => {
  it('เทียบเฉพาะ id ที่มีอยู่', () => {
    expect(orderDiffers(['a', 'b'], ['a', 'zz', 'b'])).toBe(false)
    expect(orderDiffers(['a', 'b'], ['b', 'a'])).toBe(true)
    expect(orderDiffers(['a'], [])).toBe(false)
  })
})
