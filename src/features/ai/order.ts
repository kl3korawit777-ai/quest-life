/**
 * จัดลำดับเควสตามที่ AI เสนอ: เควสที่อยู่ใน wanted สลับกันเองในตำแหน่งเดิมของกลุ่ม
 * เควสอื่นอยู่ที่เดิม แล้วเรียงเลข sort_order ใหม่; คืนเฉพาะแถวที่ค่าเปลี่ยน
 * list ต้องเรียงตามลำดับที่แสดงอยู่แล้ว
 */
export function applyOrder(list: readonly { id: string; sort_order: number }[], wanted: readonly string[]): { id: string; sort_order: number }[] {
  const byId = new Map(list.map((q) => [q.id, q]))
  const queue = wanted.flatMap((id) => byId.get(id) ?? [])
  const moving = new Set(queue.map((q) => q.id))
  let next = 0
  return list
    .map((q) => (moving.has(q.id) ? queue[next++] : q))
    .flatMap((q, pos) => (q.sort_order === pos ? [] : [{ id: q.id, sort_order: pos }]))
}

/** ลำดับปัจจุบันต่างจากที่เสนอไหม (เทียบเฉพาะเควสที่มีทั้งสองฝั่ง) */
export function orderDiffers(current: readonly string[], wanted: readonly string[]): boolean {
  const want = wanted.filter((id) => current.includes(id))
  const have = current.filter((id) => want.includes(id))
  return want.some((id, i) => id !== have[i])
}
