// Edge Function `ingest` — รับสรุปจากแหล่งภายนอก (ตอนนี้: Gmail ผ่าน Apps Script)
// verify_jwt = false: ยืนยันตัวด้วย header x-ingest-token ซึ่งตรวจในฐานข้อมูล (ingest_mail)
// เขียนได้อย่างเดียว ไม่คืนข้อมูลใด ๆ ของผู้ใช้ และห้าม log เนื้อหา
import { createClient } from 'npm:@supabase/supabase-js@2'
import { redact } from './redact.ts'

const MAX_BYTES = 256 * 1024

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
})

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method !== 'POST') return reply({ error: 'invalid_input' }, 405)
  const token = req.headers.get('x-ingest-token') ?? ''
  if (!/^[0-9a-f]{64}$/.test(token)) return reply({ error: 'unauthenticated' }, 401)
  if (Number(req.headers.get('content-length') ?? 0) > MAX_BYTES) return reply({ error: 'invalid_input' }, 413)
  const raw = await req.text()
  if (raw.length > MAX_BYTES) return reply({ error: 'invalid_input' }, 413)
  let items: unknown
  try {
    items = JSON.parse(raw)?.items
  } catch {
    return reply({ error: 'invalid_input' }, 400)
  }
  if (!Array.isArray(items)) return reply({ error: 'invalid_input' }, 400)
  // ตัดลิงก์/รหัสก่อนลงฐานข้อมูล
  const safe = items.map((m) => ({ ...(m as Record<string, unknown>), subject: redact((m as { subject?: unknown })?.subject, 300), body: redact((m as { body?: unknown })?.body, 600) }))
  const { data, error } = await db.rpc('ingest_mail', { p_token: token, p_items: safe })
  if (error) {
    const code = ['unauthenticated', 'invalid_input'].includes(error.message) ? error.message : 'ai_unavailable'
    return reply({ error: code }, code === 'unauthenticated' ? 401 : code === 'invalid_input' ? 400 : 500)
  }
  return reply({ saved: data })
})
