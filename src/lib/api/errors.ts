/** รหัส error จาก RPC (docs/backend.md §5.0) + รหัส Postgres ที่พบจาก CRUD ตรง → ข้อความไทย */
export const FALLBACK_MESSAGE = 'มีบางอย่างผิดพลาด ลองใหม่อีกครั้ง'

export const RPC_ERROR_CODES = [
  'unauthenticated',
  'not_found',
  'invalid_input',
  'already_completed',
  'not_completed',
  'insufficient_coins',
  'reward_sold_out',
  'reward_archived',
  'quest_inactive',
  'not_due',
  'timer_already_running',
  'no_active_timer',
  'timer_needs_confirm',
  'board_full',
  'links_full',
  'cv_full',
  'ai_limit',
  'ai_unavailable',
  'ai_not_configured',
  'image_unreadable',
] as const

export type RpcErrorCode = (typeof RPC_ERROR_CODES)[number]

const MESSAGES: Record<string, string> = {
  unauthenticated: 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่',
  not_found: 'ไม่พบรายการนี้',
  invalid_input: 'ข้อมูลไม่ถูกต้อง ตรวจแล้วลองใหม่',
  already_completed: 'รายการนี้ทำเสร็จไปแล้ว',
  not_completed: 'รายการนี้ยังไม่ได้ทำเสร็จ',
  insufficient_coins: 'Coins ไม่พอ',
  reward_sold_out: 'รางวัลนี้แลกครบแล้ว',
  reward_archived: 'รางวัลนี้ถูกซ่อนแล้ว',
  quest_inactive: 'เควสนี้ปิดอยู่ จึงบันทึกไม่ได้',
  not_due: 'เควสนี้ไม่ถึงรอบของวันนั้น',
  timer_already_running: 'มีการจับเวลาอยู่แล้ว (อาจจากอีกเครื่อง)',
  no_active_timer: 'หยุดจับเวลาไปแล้ว',
  timer_needs_confirm: 'จับเวลานานผิดปกติ ต้องยืนยันก่อนบันทึก',
  board_full: 'กระดานเต็มแล้ว (200 ชิ้น) ลบบางชิ้นก่อน',
  links_full: 'เพิ่มแอปได้สูงสุด 20 แอป ลบบางแอปก่อน',
  cv_full: 'บันทึกหรือด้านเต็มแล้ว (ด้านสูงสุด 20, บันทึกสูงสุด 5,000) ลบบางรายการก่อน',
  ai_limit: 'ใช้ Stella ครบโควตาของวันนี้แล้ว ลองใหม่พรุ่งนี้',
  ai_unavailable: 'Stella ตอบไม่ได้ตอนนี้ ลองใหม่อีกครั้ง',
  ai_not_configured: 'ยังไม่ได้ตั้งค่า API key ของ Stella',
  image_unreadable: 'อ่านตัวเลขจากภาพไม่ได้ ลองภาพที่ชัดกว่านี้หรือกรอกเอง',
  // รหัส Postgres จาก CRUD ตรง
  '23514': 'ข้อมูลไม่ถูกต้อง ตรวจแล้วลองใหม่',
  '23505': 'ชื่อซ้ำ ใช้ชื่ออื่น',
  '23503': 'ข้อมูลอ้างอิงไม่ถูกต้อง',
  '42501': FALLBACK_MESSAGE, // RLS/สิทธิ์: ไม่เปิดเผยรายละเอียดบัญชีอื่น
  network: 'เชื่อมต่อไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่',
  service_unavailable: 'บริการยังไม่พร้อม ลองใหม่อีกครั้ง',
}

export function errorMessage(code: string | undefined | null, detail?: { balance?: number; cost?: number }): string {
  if (code === 'insufficient_coins' && detail?.balance != null && detail.cost != null) {
    const missing = Math.max(0, detail.cost - detail.balance)
    return `Coins ไม่พอ ขาดอีก ${missing}`
  }
  return (code && MESSAGES[code]) || FALLBACK_MESSAGE
}

/** already_completed / not_completed = ข้อมูลเปลี่ยนจากอีกเครื่อง → refetch เงียบ ๆ ไม่โชว์ error */
export function isSilentRefetch(code: string | undefined | null): boolean {
  return code === 'already_completed' || code === 'not_completed'
}
