import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'

export type PaperKey = 'mint' | 'butter' | 'blush' | 'lilac' | 'peach' | 'sky'
export type StickerKey = 'heart' | 'star' | 'spark' | 'coin' | 'leaf' | 'tulip' | 'cloud' | 'done'

export interface BoardItem {
  id: string
  kind: 'note' | 'sticker'
  text: string | null
  color: PaperKey
  sticker_key: StickerKey | null
  x_pct: number
  y_pct: number
  rotation: number
  z: number
  created_at: string
}

export const boardKey = ['board'] as const
export const BOARD_LIMIT = 200
export const NOTE_W = 190
export const NOTE_H = 172
export const STICKER_SIZE = 64

/** ชื่อไทย + สีกระดาษ (docs/design/Board.dc.html) */
export const PAPERS: Record<PaperKey, { name: string; hex: string; paper: string }> = {
  mint: { name: 'มิ้นต์', hex: '#C9E6C8', paper: 'linear-gradient(135deg, #E0F3DF 0%, #C9E6C8 100%)' },
  butter: { name: 'เนย', hex: '#FFE89C', paper: 'linear-gradient(135deg, #FFF6CF 0%, #FFE89C 100%)' },
  blush: { name: 'ชมพู', hex: '#FCC7D5', paper: 'linear-gradient(135deg, #FFE6ED 0%, #FCC7D5 100%)' },
  lilac: { name: 'ม่วงอ่อน', hex: '#D5C4EC', paper: 'linear-gradient(135deg, #ECE4F7 0%, #D5C4EC 100%)' },
  peach: { name: 'พีช', hex: '#FFC8A3', paper: 'linear-gradient(135deg, #FFE6D3 0%, #FFC8A3 100%)' },
  sky: { name: 'ฟ้า', hex: '#BCDAEC', paper: 'linear-gradient(135deg, #E2F0F8 0%, #BCDAEC 100%)' },
}
export const PAPER_KEYS = Object.keys(PAPERS) as PaperKey[]

interface PathSpec {
  d: string
  fill: string
  stroke: string
  sw: number
}
const P = (d: string, fill: string, stroke: string, sw = 2.5): PathSpec => ({ d, fill, stroke, sw })
const ring = 'M32 6a26 26 0 1 0 0.01 0z'

/** สติกเกอร์ 8 แบบ (SVG path ตามดีไซน์) */
export const STICKERS: Record<StickerKey, { name: string; paths: PathSpec[] }> = {
  heart: { name: 'หัวใจ', paths: [P('M32 56C18 46 6 36 6 24a14 14 0 0 1 26-7 14 14 0 0 1 26 7c0 12-12 22-26 32z', '#FF8FB0', '#C4507A'), P('M18 20a7 5 0 0 1 9-3', 'none', '#FFFFFF', 3)] },
  star: { name: 'ดาว', paths: [P('M32 6L37 26L57 26L41 38L47 58L32 46L17 58L23 38L7 26L27 26Z', '#FFD56B', '#B9852A')] },
  spark: { name: 'ประกาย', paths: [P('M32 4C34 22 42 30 60 32C42 34 34 42 32 60C30 42 22 34 4 32C22 30 30 22 32 4Z', '#C9B8F0', '#7E63C4')] },
  coin: { name: 'เหรียญ', paths: [P(ring, '#E9A23B', '#B07422'), P('M32 16a16 16 0 1 0 0.01 0z', 'none', '#C7832A', 3)] },
  leaf: { name: 'ใบไม้', paths: [P('M10 54C10 26 30 10 56 8C54 34 38 54 10 54Z', '#9ED8B0', '#3E8A5C'), P('M14 50L44 20', 'none', '#3E8A5C', 2.5)] },
  tulip: { name: 'ทิวลิป', paths: [P('M32 42V60M32 53C27 51 23 47 21 42', 'none', '#3E8A5C', 3), P('M20 12L26 22L32 10L38 22L44 12L46 30C46 38 40 42 32 42C24 42 18 38 18 30Z', '#FFB3C7', '#C4507A')] },
  cloud: { name: 'เมฆ', paths: [P('M18 46a10 10 0 0 1 0-20a14 14 0 0 1 27-4a11 11 0 0 1 3 24z', '#FFFFFF', '#7FA4C4')] },
  done: { name: 'ทำสำเร็จ', paths: [P(ring, '#52A8A0', '#2B7A73'), P('M20 33l8 8 16-17', 'none', '#FFFFFF', 5)] },
}
export const STICKER_KEYS = Object.keys(STICKERS) as StickerKey[]

export function useBoard() {
  return useQuery({
    queryKey: boardKey,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('board_items')
        .select('id, kind, text, color, sticker_key, x_pct, y_pct, rotation, z, created_at')
        .order('created_at', { ascending: false })
      if (error) throw error
      return (data as unknown as BoardItem[]).map((r) => ({
        ...r,
        x_pct: Number(r.x_pct),
        y_pct: Number(r.y_pct),
        rotation: Number(r.rotation),
      }))
    },
  })
}

export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))
export const round1 = (n: number) => Math.round(n * 10) / 10
export const maxZ = (items: BoardItem[]) => items.reduce((m, i) => Math.max(m, i.z), 0)
