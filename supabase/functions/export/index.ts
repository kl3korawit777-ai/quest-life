// Edge Function `export` — ให้สคริปต์ในเครื่องผู้ใช้อ่านรายงานของ Stella (เก็บลง Obsidian)
// verify_jwt = false: ยืนยันตัวด้วย header x-export-token ซึ่งตรวจในฐานข้อมูล (export_reports)
// อ่านอย่างเดียว คืนเฉพาะรายงานของเจ้าของ token และห้าม log เนื้อหา
import { createClient } from 'npm:@supabase/supabase-js@2'

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
})

// ต้องระบุ charset: Windows PowerShell 5.1 ไม่งั้นอ่านภาษาไทยเพี้ยน
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } })

Deno.serve(async (req) => {
  if (req.method !== 'GET') return reply({ error: 'invalid_input' }, 405)
  const token = req.headers.get('x-export-token') ?? ''
  if (!/^[0-9a-f]{64}$/.test(token)) return reply({ error: 'unauthenticated' }, 401)
  const { data, error } = await db.rpc('export_reports', { p_token: token })
  if (error) {
    const unauth = error.message === 'unauthenticated'
    return reply({ error: unauth ? 'unauthenticated' : 'ai_unavailable' }, unauth ? 401 : 500)
  }
  return reply({ reports: data })
})
