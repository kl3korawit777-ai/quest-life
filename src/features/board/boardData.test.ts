import { describe, expect, it } from 'vitest'
import { PAPER_KEYS, STICKER_KEYS, clamp, maxZ, round1, type BoardItem } from './boardData'

describe('boardData', () => {
  it('มีสีกระดาษ 6 แบบและสติกเกอร์ 8 แบบ ตรง CHECK ของ DB', () => {
    expect(PAPER_KEYS).toEqual(['mint', 'butter', 'blush', 'lilac', 'peach', 'sky'])
    expect(STICKER_KEYS).toEqual(['heart', 'star', 'spark', 'coin', 'leaf', 'tulip', 'cloud', 'done'])
  })
  it('clamp / round1', () => {
    expect(clamp(120, 0, 85)).toBe(85)
    expect(clamp(-3, 0, 85)).toBe(0)
    expect(round1(12.345)).toBe(12.3)
  })
  it('maxZ', () => {
    expect(maxZ([])).toBe(0)
    expect(maxZ([{ z: 3 }, { z: 9 }] as BoardItem[])).toBe(9)
  })
})
