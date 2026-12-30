import { describe, expect, it } from 'vitest'
import { cleanImageValues, parseImages } from '../../../supabase/functions/ai/health'
import { addDays, average, healthScore, periodStats, planTiles } from './logic'

describe('healthScore', () => {
  it('เต็มเมื่อถึงเป้าทุกค่า', () => {
    expect(healthScore({ steps: 12000, calories: 456, exercise_minutes: 73, sleep_minutes: 425, stress: 20 })).toBe(100)
  })
  it('ค่าน้อยเกินไปไม่ให้คะแนน', () => {
    expect(healthScore({ steps: 5000 })).toBeNull()
    expect(healthScore({ steps: 5000, calories: 300 })).toBe(75)
  })
})

describe('วันที่และค่าเฉลี่ย', () => {
  it('ข้ามเดือน/ปี', () => {
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31')
  })
  it('ไม่นับวันที่ไม่มีค่า', () => {
    expect(average([10, null, 20])).toBe(15)
    expect(average([null])).toBeNull()
  })
})

describe('planTiles', () => {
  it('ภาพเล็กไม่ย่อ', () => {
    expect(planTiles(600, 900).tiles).toEqual([{ y: 0, height: 900 }])
  })
  it('ภาพยาวมากถูกย่อให้ไม่เกิน 8 ชิ้น และครบความสูง', () => {
    const p = planTiles(1080, 20000)
    expect(p.tiles).toHaveLength(8)
    expect(p.tiles.reduce((a, t) => a + t.height, 0)).toBe(p.height)
    expect(p.height).toBeLessThanOrEqual(9600)
  })
})

describe('ผลอ่านภาพ', () => {
  it('ตัดค่าที่นอกช่วง', () => {
    expect(cleanImageValues('{"steps":9159,"stress":500,"heart_rate":76.5}')).toEqual({
      steps: 9159, calories: null, exercise_minutes: null, sleep_minutes: null, heart_rate: null, stress: null,
    })
    expect(cleanImageValues('{"steps":null}')).toBeNull()
    expect(cleanImageValues('x')).toBeNull()
  })
  it('รับเฉพาะ base64 1–8 ชิ้น', () => {
    expect(parseImages(['abcd=='])).toEqual(['abcd=='])
    expect(parseImages([])).toBeNull()
    expect(parseImages(['data:image/png;base64,abc'])).toBeNull()
    expect(parseImages(Array(9).fill('abcd'))).toBeNull()
  })
})

describe('periodStats', () => {
  it('สรุปช่วงและเทียบช่วงก่อน', () => {
    expect(periodStats([10, null, 30], [10, 10], (n) => n >= 20)).toEqual({ count: 2, avg: 20, max: 30, min: 10, met: 1, change: 100 })
  })
  it('ไม่มีข้อมูล', () => {
    expect(periodStats([null], [null])).toEqual({ count: 0, avg: null, max: null, min: null, met: 0, change: null })
  })
})
