import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

/** true เมื่อตั้งค่า .env ครบ ไม่ตั้ง = แสดงหน้าแจ้งแทนการพังทั้งแอป */
export const isConfigured = Boolean(url && key)

// ใช้ publishable key เท่านั้น (ห้ามมี service_role ใน bundle)
// ล็อกอินด้วย email+password จึงไม่ต้องอ่าน token จาก URL (detectSessionInUrl: false)
// เพราะ HashRouter ใช้ส่วน # ของ URL อยู่แล้ว
export const supabase: SupabaseClient = createClient(
  url ?? 'http://localhost:54321',
  key ?? 'missing-key',
  { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } },
)
