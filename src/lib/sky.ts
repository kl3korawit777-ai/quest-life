/** ผสมสี #RRGGBB สองสี (p = 0 → a, p = 1 → b) */
export function mixColor(a: string, b: string, p: number): string {
  const t = Math.min(1, Math.max(0, p))
  const ch = (c: string, i: number) => parseInt(c.slice(1 + i * 2, 3 + i * 2), 16)
  let out = '#'
  for (let i = 0; i < 3; i++) {
    out += Math.round(ch(a, i) + (ch(b, i) - ch(a, i)) * t).toString(16).padStart(2, '0')
  }
  return out
}

/** ท้องฟ้าตามความคืบหน้าเควสวันนี้ p = เควสครบ / เควสทั้งหมด (CLAUDE.md §5) */
export function skyFor(p: number) {
  const t = Math.min(1, Math.max(0, p))
  return {
    top: mixColor('#C3CCE4', '#9BD6CF', t),
    bottom: mixColor('#E7E4EF', '#F5F8EC', t),
    sunTop: `${86 - 66 * t}%`,
    sunAlpha: 0.28 + 0.5 * t,
  }
}

/** p เริ่มต้นเมื่อยังไม่มีข้อมูลของวันนี้ */
export const DEFAULT_SKY_PROGRESS = 0.25
