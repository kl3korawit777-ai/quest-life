import { describe, expect, it } from 'vitest'
import { mixColor, skyFor } from './sky'

describe('sky', () => {
  it('mixColor ที่ปลายทั้งสองข้างและตรงกลาง', () => {
    expect(mixColor('#000000', '#ffffff', 0)).toBe('#000000')
    expect(mixColor('#000000', '#ffffff', 1)).toBe('#ffffff')
    expect(mixColor('#000000', '#ffffff', 0.5)).toBe('#808080')
  })
  it('skyFor p=0 / p=1 ตามสูตร', () => {
    expect(skyFor(0)).toMatchObject({ top: '#c3cce4', bottom: '#e7e4ef', sunTop: '86%' })
    const full = skyFor(1)
    expect(full.top).toBe('#9bd6cf')
    expect(full.sunTop).toBe('20%')
    expect(full.sunAlpha).toBeCloseTo(0.78)
  })
  it('p นอกช่วงถูก clamp', () => {
    expect(skyFor(5).top).toBe(skyFor(1).top)
    expect(skyFor(-1).top).toBe(skyFor(0).top)
  })
})
