import { describe, expect, it } from 'vitest'
import { hoursText } from './useMonth'

describe('hoursText', () => {
  it('แปลงนาทีเป็นชั่วโมงทศนิยม 1 ตำแหน่ง', () => {
    expect(hoursText(0)).toBe('0')
    expect(hoursText(90)).toBe('1.5')
    expect(hoursText(120)).toBe('2')
    expect(hoursText(50)).toBe('0.8')
  })
})
