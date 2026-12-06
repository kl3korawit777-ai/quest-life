import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { errorMessage, FALLBACK_MESSAGE, RPC_ERROR_CODES } from './errors'

const dir = join(process.cwd(), 'supabase', 'migrations')

/** รหัสที่ migration ทุกไฟล์ใช้ผ่าน raise_error('...') */
function codesInMigrations(): string[] {
  const found = new Set<string>()
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.sql'))) {
    const sql = readFileSync(join(dir, f), 'utf8')
    for (const m of sql.matchAll(/raise_error\(\s*'([a-z_]+)'/g)) found.add(m[1])
  }
  return [...found].sort()
}

describe('รหัส error ใน migration', () => {
  const codes = codesInMigrations()

  it('พบรหัสอย่างน้อยชุดของ Phase 1', () => {
    for (const c of ['unauthenticated', 'invalid_input', 'not_found', 'already_completed', 'not_completed']) {
      expect(codes).toContain(c)
    }
  })

  it.each(codes)('%s มีข้อความไทยเฉพาะ (ไม่ใช่ข้อความทั่วไป) และอยู่ในรายการรหัส', (code) => {
    expect(RPC_ERROR_CODES as readonly string[]).toContain(code)
    expect(errorMessage(code)).not.toBe(FALLBACK_MESSAGE)
  })
})
