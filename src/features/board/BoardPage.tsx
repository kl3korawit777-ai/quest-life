import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Glass, Icon, QueryError, Skeleton, useToast } from '../../components/ui'
import { supabase } from '../../lib/supabase'
import { errorMessage } from '../../lib/api/errors'
import {
  BOARD_LIMIT, NOTE_H, NOTE_W, PAPERS, PAPER_KEYS, STICKERS, STICKER_KEYS, STICKER_SIZE,
  boardKey, clamp, maxZ, round1, useBoard,
  type BoardItem, type PaperKey, type StickerKey,
} from './boardData'

function useIsWide() {
  const q = '(min-width: 768px)'
  const [wide, setWide] = useState(() => (typeof window.matchMedia === 'function' ? window.matchMedia(q).matches : true))
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const m = window.matchMedia(q)
    const on = () => setWide(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])
  return wide
}

function StickerSvg({ k, size, label }: { k: StickerKey; size: number; label?: string }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {STICKERS[k].paths.map((p, i) => (
        <path key={i} d={p.d} fill={p.fill} stroke={p.stroke} strokeWidth={p.sw} strokeLinecap="round" strokeLinejoin="round" />
      ))}
    </svg>
  )
}

function ColorDots({ current, onPick, size = 13, compact = false }: { current: PaperKey; onPick: (k: PaperKey) => void; size?: number; compact?: boolean }) {
  return (
    <>
      {PAPER_KEYS.map((k) => (
        <button
          key={k}
          type="button"
          onClick={() => onPick(k)}
          aria-label={`กระดาษสี${PAPERS[k].name}`}
          aria-pressed={current === k}
          className={`grid w-[22px] place-items-center border-0 bg-transparent p-0 ${compact ? 'h-6' : 'h-11'}`}
        >
          <span
            style={{
              width: size, height: size, borderRadius: '50%', background: PAPERS[k].hex,
              border: `1.5px solid ${current === k ? 'rgba(19,48,58,0.6)' : 'rgba(255,255,255,0.9)'}`,
              boxShadow: '0 1px 2px rgba(0,0,0,0.18)',
            }}
          />
        </button>
      ))}
    </>
  )
}

const TOOL_BTN = 'grid h-[26px] w-[26px] place-items-center rounded-full border border-[rgba(19,48,58,0.15)] bg-white/70 p-0'

type Patch = Partial<Pick<BoardItem, 'text' | 'color' | 'x_pct' | 'y_pct' | 'rotation' | 'z'>>

export function BoardPage() {
  const board = useBoard()
  const qc = useQueryClient()
  const toast = useToast()
  const wide = useIsWide()
  const items = board.data ?? []
  const notes = items.filter((i) => i.kind === 'note')
  const stickers = items.filter((i) => i.kind === 'sticker')

  const [panelOpen, setPanelOpen] = useState(true)
  const [draft, setDraft] = useState('')
  const [newColor, setNewColor] = useState<PaperKey>('butter')
  const [shake, setShake] = useState(false)
  const [gone, setGone] = useState<Record<string, true>>({})
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null)
  const [ghost, setGhost] = useState<{ k: StickerKey; x: number; y: number; over: boolean } | null>(null)
  const boardRef = useRef<HTMLDivElement>(null)
  const skipClick = useRef(false)

  const fail = (e: unknown) => toast.show(errorMessage((e as { message?: string }).message), 'error')

  const add = useMutation({
    mutationFn: async (row: Record<string, unknown>) => {
      const { error } = await supabase.from('board_items').insert(row)
      if (error) throw error
    },
    onError: fail,
    onSettled: () => qc.invalidateQueries({ queryKey: boardKey }),
  })
  const update = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Patch }) => {
      const { error } = await supabase.from('board_items').update(patch).eq('id', id)
      if (error) throw error
    },
    // ปรับใน cache ทันที ผิดพลาด → โหลดค่าจริงกลับ (ตำแหน่งเดิม) + toast
    onMutate: ({ id, patch }) => {
      qc.setQueryData<BoardItem[]>(boardKey, (old) => old?.map((i) => (i.id === id ? { ...i, ...patch } : i)))
    },
    onError: fail,
    onSettled: () => qc.invalidateQueries({ queryKey: boardKey }),
  })
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('board_items').delete().eq('id', id)
      if (error) throw error
    },
    onError: (e, id) => {
      setGone((g) => {
        const n = { ...g }
        delete n[id]
        return n
      })
      fail(e)
    },
    onSettled: () => qc.invalidateQueries({ queryKey: boardKey }),
  })

  function removeItem(id: string) {
    setGone((g) => ({ ...g, [id]: true }))
    window.setTimeout(() => remove.mutate(id), 450)
  }

  function addNote(e: React.FormEvent) {
    e.preventDefault()
    const text = draft.trim()
    if (!text) return setShake(true)
    add.mutate({
      kind: 'note', text, color: newColor,
      x_pct: 8 + Math.round(Math.random() * 70), y_pct: 12 + Math.round(Math.random() * 40),
      rotation: Math.round((Math.random() * 8 - 4) * 10) / 10 || 2,
      z: Math.min(10000, maxZ(items) + 1),
    })
    setDraft('')
  }

  function placeSticker(k: StickerKey, x: number, y: number, rotation = Math.round(Math.random() * 30 - 15)) {
    add.mutate({
      kind: 'sticker', sticker_key: k, color: 'mint',
      x_pct: clamp(round1(x), 0, 100), y_pct: clamp(round1(y), 0, 100), rotation,
      z: Math.min(10000, maxZ(items) + 1),
    })
  }

  /* ---------- ลากโน้ต/สติกเกอร์บนกระดาน ---------- */
  const dragMeta = useRef<{ offX: number; offY: number; w: number; h: number; startX: number; startY: number; moved: boolean } | null>(null)

  function itemDown(e: RPointerEvent<HTMLElement>, it: BoardItem, w: number, h: number) {
    if ((e.target as HTMLElement).closest('button')) return
    if (e.button !== undefined && e.button !== 0) return
    const r = boardRef.current?.getBoundingClientRect()
    if (!r) return
    dragMeta.current = {
      offX: e.clientX - r.left - (it.x_pct / 100) * r.width,
      offY: e.clientY - r.top - (it.y_pct / 100) * r.height,
      w, h, startX: e.clientX, startY: e.clientY, moved: false,
    }
    e.currentTarget.setPointerCapture(e.pointerId)
    setDrag({ id: it.id, x: it.x_pct, y: it.y_pct })
    e.preventDefault()
  }
  function itemMove(e: RPointerEvent<HTMLElement>) {
    const m = dragMeta.current
    const r = boardRef.current?.getBoundingClientRect()
    if (!m || !r || !drag) return
    if (Math.abs(e.clientX - m.startX) + Math.abs(e.clientY - m.startY) > 3) m.moved = true
    const x = (clamp(e.clientX - r.left - m.offX, 0, r.width - m.w) / r.width) * 100
    const y = (clamp(e.clientY - r.top - m.offY, 0, r.height - m.h) / r.height) * 100
    setDrag({ id: drag.id, x: round1(x), y: round1(y) })
  }
  function itemUp() {
    const m = dragMeta.current
    dragMeta.current = null
    const d = drag
    setDrag(null)
    if (!m || !d || !m.moved) return
    // บันทึกตอนปล่อยเท่านั้น
    update.mutate({ id: d.id, patch: { x_pct: d.x, y_pct: d.y, z: Math.min(10000, maxZ(items) + 1) } })
  }
  function itemKey(e: React.KeyboardEvent, it: BoardItem, maxX: number, maxY: number) {
    const step = ({ ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, -2], ArrowDown: [0, 2] } as Record<string, number[]>)[e.key]
    if (!step) return
    e.preventDefault()
    update.mutate({ id: it.id, patch: { x_pct: clamp(round1(it.x_pct + step[0]), 0, maxX), y_pct: clamp(round1(it.y_pct + step[1]), 0, maxY) } })
  }

  /* ---------- ลากสติกเกอร์จากถาด ---------- */
  function trayDown(e: RPointerEvent<HTMLButtonElement>, k: StickerKey) {
    if (e.button !== undefined && e.button !== 0) return
    const sx = e.clientX, sy = e.clientY
    let moved = false
    const over = (x: number, y: number) => {
      const r = boardRef.current?.getBoundingClientRect()
      return !!r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom
    }
    const move = (ev: PointerEvent) => {
      if (Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) > 5) moved = true
      if (moved) setGhost({ k, x: ev.clientX, y: ev.clientY, over: over(ev.clientX, ev.clientY) })
    }
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      setGhost(null)
      if (!moved) return
      skipClick.current = true
      const r = boardRef.current?.getBoundingClientRect()
      if (r && over(ev.clientX, ev.clientY) && ev.type === 'pointerup') {
        placeSticker(k, ((ev.clientX - r.left - STICKER_SIZE / 2) / r.width) * 100, ((ev.clientY - r.top - STICKER_SIZE / 2) / r.height) * 100)
      }
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }
  function trayClick(k: StickerKey) {
    if (skipClick.current) {
      skipClick.current = false
      return
    }
    placeSticker(k, 45 + Math.round(Math.random() * 8), 30 + Math.round(Math.random() * 8))
  }

  const countText = `โน้ต ${notes.length} แผ่น และสติกเกอร์ ${stickers.length} ชิ้น${wide ? ' ลากไปวางตรงไหนก็ได้' : ''}`
  const full = items.length >= BOARD_LIMIT

  const composer = (
    <>
      <form onSubmit={addNote} className="flex flex-wrap items-center gap-2">
        <label htmlFor="nn" className="sr-only">
          ข้อความบนโน้ตใหม่
        </label>
        <input
          id="nn"
          value={draft}
          maxLength={160}
          placeholder="เขียนข้อความให้กำลังใจตัวเอง"
          aria-invalid={shake || undefined}
          onChange={(e) => {
            setDraft(e.target.value)
            setShake(false)
          }}
          className="h-[46px] min-w-0 flex-[1_1_240px] rounded-2xl bg-[var(--surface)] px-4 text-base text-[var(--ink)]"
          style={{ border: `1px solid ${shake ? '#B04A4A' : 'var(--line)'}`, fontFamily: 'var(--font-note)' }}
        />
        <div role="group" aria-label="สีกระดาษของโน้ตใหม่" className="flex">
          {PAPER_KEYS.map((k) => (
            <button key={k} type="button" onClick={() => setNewColor(k)} aria-label={`กระดาษสี${PAPERS[k].name}`} aria-pressed={newColor === k} className="grid h-11 w-7 place-items-center border-0 bg-transparent p-0">
              <span style={{ width: 20, height: 20, borderRadius: '50%', background: PAPERS[k].hex, outline: newColor === k ? '2px solid var(--ink)' : 'none', outlineOffset: 2, boxShadow: '0 1px 3px rgba(0,0,0,0.15)' }} />
            </button>
          ))}
        </div>
        <button type="submit" disabled={add.isPending} className="press h-[46px] rounded-2xl border-0 bg-[var(--accent)] px-5 text-[15px] font-semibold text-white">
          ติดโน้ต
        </button>
      </form>
      {shake ? (
        <p role="alert" className="m-0 text-[13px] font-semibold text-[var(--danger)]">
          เขียนข้อความก่อนติดโน้ต
        </p>
      ) : null}
      {full ? (
        <p role="status" className="m-0 text-[13px] text-[var(--ink-soft)]">
          กระดานเต็มแล้ว (200 ชิ้น) ลบบางชิ้นก่อน
        </p>
      ) : null}
      <div className="flex items-center gap-2.5">
        <span className="whitespace-nowrap border-r-[1.5px] border-dashed border-[var(--line)] pr-2.5 text-[13px] font-semibold text-[var(--ink-soft)]">สติกเกอร์</span>
        <div className="flex min-w-0 flex-1 gap-1 overflow-x-auto px-0.5 py-1">
          {STICKER_KEYS.map((k) => (
            <button
              key={k}
              type="button"
              onPointerDown={wide ? (e) => trayDown(e, k) : undefined}
              onClick={() => trayClick(k)}
              aria-label={`ติดสติกเกอร์${STICKERS[k].name}${wide ? ' กดเพื่อวางกลางกระดาน หรือลากไปวาง' : ''}`}
              className="press grid h-12 w-12 flex-none cursor-grab place-items-center rounded-[14px] border border-[var(--edge)] bg-[var(--surface-soft)] p-0"
              style={{ touchAction: 'none' }}
            >
              <StickerSvg k={k} size={34} />
            </button>
          ))}
        </div>
      </div>
    </>
  )

  if (board.isPending) return <Skeleton rows={4} label="กำลังโหลดกระดาน" />
  if (board.isError)
    return (
      <Glass className="p-5">
        <QueryError message="โหลดกระดานไม่สำเร็จ" onRetry={() => void board.refetch()} />
      </Glass>
    )

  /* ---------- มือถือ: รายการการ์ด 2 คอลัมน์ ลากไม่ได้ ---------- */
  if (!wide) {
    return (
      <Glass as="section" aria-labelledby="b-h" className="flex flex-col gap-4 p-4">
        <div>
          <h1 id="b-h" className="m-0 text-[28px] font-bold tracking-tight">
            กระดาน
          </h1>
          <p className="m-0 mt-0.5 text-sm text-[var(--ink-soft)]">{countText}</p>
        </div>
        <Glass pane className="flex flex-col gap-2.5 p-3">{composer}</Glass>
        {stickers.length > 0 ? (
          <div className="flex flex-wrap gap-2" aria-label="สติกเกอร์บนกระดาน" role="group">
            {stickers.map((s) => (
              <div key={s.id} className={`relative ${gone[s.id] ? 'bye' : ''}`}>
                <StickerSvg k={s.sticker_key as StickerKey} size={56} label={`สติกเกอร์${STICKERS[s.sticker_key as StickerKey].name}`} />
                <button type="button" onClick={() => removeItem(s.id)} aria-label={`ลบสติกเกอร์${STICKERS[s.sticker_key as StickerKey].name}`} className={`${TOOL_BTN} absolute -right-2 -top-2 text-[#7E3B4A]`}>
                  <Icon name="close" size={11} />
                </button>
              </div>
            ))}
          </div>
        ) : null}
        {notes.length === 0 ? <p className="m-0 text-[15px] text-[var(--ink-soft)]">ยังไม่มีโน้ต เขียนข้อความให้กำลังใจตัวเองด้านบนได้เลย</p> : null}
        <div className="grid grid-cols-2 gap-3">
          {notes.map((n) => (
            <div
              key={n.id}
              className={`relative flex min-h-[150px] flex-col gap-2 rounded-[3px_3px_16px_3px] px-3 pb-3 pt-4 ${gone[n.id] ? 'bye' : ''}`}
              style={{ background: PAPERS[n.color].paper, boxShadow: '0 6px 12px -6px rgba(19,48,58,0.3)' }}
            >
              <p className="m-0 flex-1 text-base leading-normal text-[#4A3A40]" style={{ fontFamily: 'var(--font-note)', whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>
                {n.text}
              </p>
              <div className="flex items-center">
                <ColorDots current={n.color} onPick={(k) => update.mutate({ id: n.id, patch: { color: k } })} />
                <button type="button" onClick={() => removeItem(n.id)} aria-label="ลบโน้ตนี้" className={`${TOOL_BTN} ml-auto text-[#7E3B4A]`}>
                  <Icon name="close" size={12} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </Glass>
    )
  }

  /* ---------- จอ ≥ 768px: กระดานลากวาง ---------- */
  const pos = (it: BoardItem) => (drag && drag.id === it.id ? { x: drag.x, y: drag.y } : { x: it.x_pct, y: it.y_pct })
  return (
    <>
      <Glass as="section" aria-labelledby="b-h" className="relative h-[720px] overflow-hidden">
        <div ref={boardRef} className="board-dots absolute inset-0">
          <div className="pointer-events-none absolute left-6 top-5">
            <h1 id="b-h" className="m-0 text-[28px] font-bold tracking-tight">
              กระดาน
            </h1>
            <p className="m-0 mt-0.5 text-sm text-[var(--ink-soft)]">{countText}</p>
          </div>
          {board.data && items.length === 0 ? (
            <p className="pointer-events-none absolute left-6 top-24 m-0 text-[15px] text-[var(--ink-soft)]">ยังไม่มีอะไรบนกระดาน เขียนโน้ตหรือลากสติกเกอร์มาวางได้เลย</p>
          ) : null}

          {ghost?.over ? <div aria-hidden="true" className="dropzone pointer-events-none absolute inset-2.5 rounded-[22px] border-2 border-dashed border-[rgba(36,114,109,0.55)]" /> : null}

          {notes.map((n) => {
            const p = pos(n)
            const dragging = drag?.id === n.id
            return (
              <div
                key={n.id}
                className={`note ${gone[n.id] ? 'bye' : dragging ? 'lift' : ''}`}
                onPointerDown={(e) => itemDown(e, n, NOTE_W, NOTE_H)}
                onPointerMove={itemMove}
                onPointerUp={itemUp}
                onPointerCancel={itemUp}
                style={{
                  position: 'absolute', left: `${p.x}%`, top: `${p.y}%`, zIndex: n.z, width: NOTE_W, minHeight: NOTE_H,
                  boxSizing: 'border-box', padding: '30px 18px 26px', borderRadius: '3px 3px 16px 3px', background: PAPERS[n.color].paper,
                  transform: `rotate(${n.rotation}deg)`, cursor: 'grab', touchAction: 'none', userSelect: 'none',
                }}
              >
                <span aria-hidden="true" style={{ position: 'absolute', top: -9, left: '50%', width: 80, height: 22, marginLeft: -40, transform: 'rotate(-3deg)', background: 'repeating-linear-gradient(135deg, rgba(255,255,255,0.55) 0 8px, rgba(255,255,255,0.25) 8px 16px), linear-gradient(135deg, rgba(255,210,220,0.85), rgba(190,220,230,0.85))', boxShadow: '0 2px 4px rgba(19,48,58,0.16)' }} />
                <span aria-hidden="true" style={{ position: 'absolute', right: 0, bottom: 0, width: 24, height: 24, borderBottomRightRadius: 16, background: 'linear-gradient(135deg, transparent 50%, rgba(255,255,255,0.85) 50%, rgba(0,0,0,0.05) 72%, rgba(0,0,0,0.14) 100%)', clipPath: 'polygon(100% 0, 0 100%, 100% 100%)' }} />
                <div className="tools absolute left-1.5 right-1.5 top-0 flex items-center gap-0.5">
                  <ColorDots compact current={n.color} onPick={(k) => update.mutate({ id: n.id, patch: { color: k } })} />
                  <button
                    type="button"
                    onKeyDown={(e) => itemKey(e, n, 100 - (NOTE_W / (boardRef.current?.clientWidth || 1000)) * 100, 100 - (NOTE_H / 720) * 100)}
                    aria-label="ย้ายโน้ตนี้ ใช้ปุ่มลูกศร"
                    className={`${TOOL_BTN} ml-auto cursor-grab text-[var(--ink-soft)]`}
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3" />
                    </svg>
                  </button>
                  <button type="button" onClick={() => removeItem(n.id)} aria-label="ลบโน้ตนี้" className={`${TOOL_BTN} text-[#7E3B4A]`}>
                    <Icon name="close" size={12} />
                  </button>
                </div>
                <p className="m-0 text-[17px] font-medium leading-normal text-[#4A3A40]" style={{ fontFamily: 'var(--font-note)', whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>
                  {n.text}
                </p>
              </div>
            )
          })}

          {stickers.map((s) => {
            const p = pos(s)
            const k = s.sticker_key as StickerKey
            const dragging = drag?.id === s.id
            return (
              <div
                key={s.id}
                className={`stk ${gone[s.id] ? 'bye' : dragging ? 'lift' : ''}`}
                onPointerDown={(e) => itemDown(e, s, STICKER_SIZE, STICKER_SIZE)}
                onPointerMove={itemMove}
                onPointerUp={itemUp}
                onPointerCancel={itemUp}
                style={{ position: 'absolute', left: `${p.x}%`, top: `${p.y}%`, zIndex: s.z, width: STICKER_SIZE, height: STICKER_SIZE, transform: `rotate(${s.rotation}deg)`, cursor: 'grab', touchAction: 'none', filter: 'drop-shadow(0 5px 8px rgba(19,48,58,0.22))' }}
              >
                <StickerSvg k={k} size={STICKER_SIZE} label={`สติกเกอร์${STICKERS[k].name}`} />
                <button
                  type="button"
                  className="tools absolute -right-2 -top-2 grid h-6 w-6 place-items-center rounded-full border border-[rgba(19,48,58,0.15)] bg-white/85 p-0 text-[#7E3B4A]"
                  onClick={() => removeItem(s.id)}
                  onKeyDown={(e) => itemKey(e, s, 100 - (STICKER_SIZE / (boardRef.current?.clientWidth || 1000)) * 100, 100 - (STICKER_SIZE / 720) * 100)}
                  aria-label={`ลบสติกเกอร์${STICKERS[k].name}`}
                >
                  <Icon name="close" size={11} />
                </button>
              </div>
            )
          })}

          {panelOpen ? (
            <Glass className="absolute bottom-4 left-1/2 z-[900] flex w-[min(760px,calc(100%-32px))] -translate-x-1/2 flex-col gap-2.5 px-4 py-3.5" radius={24}>
              <button type="button" onClick={() => setPanelOpen(false)} aria-label="ซ่อนแผงเขียนโน้ต" className="absolute -right-2.5 -top-3 grid h-8 w-8 place-items-center rounded-full border border-[var(--line)] bg-[var(--dialog-bg)] p-0 text-[var(--ink-soft)] shadow-md">
                <Icon name="close" size={12} />
              </button>
              {composer}
            </Glass>
          ) : (
            <button type="button" onClick={() => setPanelOpen(true)} className="glass press absolute bottom-[18px] left-1/2 z-[900] inline-flex h-[46px] -translate-x-1/2 items-center gap-2 rounded-full px-5 text-[15px] font-semibold text-[var(--ink)]">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
              </svg>
              เขียนโน้ตหรือติดสติกเกอร์
            </button>
          )}
        </div>
      </Glass>
      {ghost && ghost.k ? (
        <div aria-hidden="true" style={{ position: 'fixed', left: ghost.x, top: ghost.y, zIndex: 2000, width: 64, height: 64, margin: '-32px 0 0 -32px', transform: 'rotate(-6deg) scale(1.1)', pointerEvents: 'none', filter: 'drop-shadow(0 12px 18px rgba(19,48,58,0.3))' }}>
          <StickerSvg k={ghost.k} size={64} />
        </div>
      ) : null}
    </>
  )
}
