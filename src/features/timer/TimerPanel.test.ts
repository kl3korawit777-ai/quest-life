import { describe, expect, it } from 'vitest'
import { formatElapsed } from './TimerPanel'

describe('formatElapsed', () => {
  it('mm:ss ก่อน 1 ชม. และ h:mm:ss หลังจากนั้น', () => {
    expect(formatElapsed(0)).toBe('00:00')
    expect(formatElapsed(125)).toBe('02:05')
    expect(formatElapsed(3600)).toBe('1:00:00')
    expect(formatElapsed(3725)).toBe('1:02:05')
    expect(formatElapsed(-5)).toBe('00:00')
  })
})
