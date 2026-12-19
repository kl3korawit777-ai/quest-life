import { describe, expect, it } from 'vitest'
import { buildExport, parseImport } from './importExport'
import { reduceValues, spanWeeks, summarizeArea } from './stats'
import type { CvArea, CvEntry } from './types'
import { addWeeks, getWeekStart, isoWeek, monthsOf, validDate } from './weeks'

describe('weeks', () => {
  it('หาวันจันทร์ของสัปดาห์', () => {
    expect(getWeekStart('2026-12-17')).toBe('2026-12-14')
    expect(getWeekStart('2026-12-14')).toBe('2026-12-14')
    expect(getWeekStart('2026-12-20')).toBe('2026-12-14')
    expect(getWeekStart('2027-01-01')).toBe('2026-12-28')
  })
  it('เลขสัปดาห์ ISO ข้ามปี', () => {
    expect(isoWeek('2026-12-28')).toEqual({ y: 2026, w: 53 })
    expect(isoWeek('2027-01-04')).toEqual({ y: 2027, w: 1 })
    expect(isoWeek('2026-12-14')).toEqual({ y: 2026, w: 51 })
  })
  it('addWeeks / monthsOf / validDate', () => {
    expect(addWeeks('2026-12-28', 1)).toBe('2027-01-04')
    expect(monthsOf('2026-12-28')).toEqual(['2026-12', '2027-01'])
    expect(validDate('2026-02-30')).toBe(false)
    expect(validDate('2026-12-14')).toBe(true)
  })
})

const area: CvArea = {
  id: 'a1', name: 'การเงิน', icon_key: 'wallet', color: 'c5', goal: '', hidden: false, sort_order: 0,
  metrics: [{ id: 'in', label: 'รายรับ', unit: 'บาท', agg: 'sum' }, { id: 'port', label: 'พอร์ต', unit: 'บาท', agg: 'last' }],
}
const entry = (id: string, w: string, v: Record<string, number>, u = '2026-01-01'): CvEntry =>
  ({ id, area_id: 'a1', week_start: w, title: id, note: '', metric_values: v, tags: [], updated_at: u })

describe('stats', () => {
  it('reduceValues ตามวิธีสรุป (ใหม่ → เก่า)', () => {
    expect(reduceValues([3, 2, 1], 'sum')).toBe(6)
    expect(reduceValues([3, 2, 1], 'last')).toBe(3)
    expect(reduceValues([3, 2, 1], 'avg')).toBe(2)
    expect(reduceValues([], 'sum')).toBeNull()
  })
  it('spanWeeks เรียงเก่า → ใหม่ และ all เริ่มที่สัปดาห์แรก', () => {
    expect(spanWeeks('12', '2026-12-14', '2026-01-05')).toHaveLength(12)
    expect(spanWeeks('12', '2026-12-14', '2026-01-05').at(-1)).toBe('2026-12-14')
    expect(spanWeeks('all', '2026-12-14', '2026-11-30')).toEqual(['2026-11-30', '2026-12-07', '2026-12-14'])
  })
  it('summarizeArea: ผลรวม ค่าล่าสุด สตรีค', () => {
    const es = [entry('a', '2026-12-07', { in: 100, port: 10 }), entry('b', '2026-12-14', { in: 50, port: 20 }), entry('c', '2026-11-23', { in: 1 })]
    const weeks = spanWeeks('12', '2026-12-14', '2026-11-23')
    const s = summarizeArea(area, es, weeks, '2026-12-14')
    expect(s.streak).toBe(2)
    expect(s.metrics[0].total).toBe(151)
    expect(s.metrics[1].total).toBe(20)
    expect(s.metrics[0].series.at(-1)).toBe(50)
  })
  it('สตรีคนับจากสัปดาห์ก่อนถ้าสัปดาห์นี้ยังไม่บันทึก', () => {
    const s = summarizeArea(area, [entry('a', '2026-12-07', {})], ['2026-12-07', '2026-12-14'], '2026-12-14')
    expect(s.streak).toBe(1)
  })
})

describe('import/export', () => {
  const legacy = {
    schemaVersion: 1,
    areas: [{ id: 'daily', name: 'ชีวิต', icon: '🏠', color: 'c1', metrics: [{ id: 'mood', label: 'พอใจ', unit: '', agg: 'avg' }] }],
    entries: [
      { id: 'x', areaId: 'daily', weekStart: '2026-12-17', title: 'ทดสอบ', values: { mood: 8, bad: 'x' }, tags: ['a'] },
      { id: 'y', areaId: 'ไม่มี', weekStart: '2026-12-14', title: 'ไม่มีด้าน' },
    ],
  }
  it('อ่านไฟล์รุ่นเดิม: ไอคอนอีโมจิ → คีย์, ปรับเป็นวันจันทร์, ทิ้งแถวที่ไม่มีด้าน', () => {
    const d = parseImport(legacy)
    expect(d.areas[0].icon_key).toBe('home')
    expect(d.entries).toHaveLength(1)
    expect(d.entries[0].week_start).toBe('2026-12-14')
    expect(d.entries[0].metric_values).toEqual({ mood: 8 })
  })
  it('ปฏิเสธไฟล์ผิดรูปแบบหรือรุ่นใหม่กว่า', () => {
    expect(() => parseImport({})).toThrow()
    expect(() => parseImport({ ...legacy, schemaVersion: 2 })).toThrow()
  })
  it('ส่งออกแล้วนำเข้าได้ข้อมูลเดิม', () => {
    const json = buildExport([area], [entry('a', '2026-12-14', { in: 5 })], new Date('2026-12-17T00:00:00Z'))
    const d = parseImport(JSON.parse(json))
    expect(d.areas[0].name).toBe('การเงิน')
    expect(d.entries[0].metric_values).toEqual({ in: 5 })
  })
})
