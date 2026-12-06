import { useSyncExternalStore } from 'react'

export type ThemeChoice = 'light' | 'dark' | 'auto'
export type ResolvedTheme = 'light' | 'dark'

export interface ThemeSettings {
  theme: ThemeChoice
  accent: string
  /** 0.25–0.80 (ความทึบกระจกบนธีมสว่าง) */
  glass_opacity: number
}

/** สีหลัก 6 สี (CLAUDE.md §5) */
export const ACCENTS: readonly { name: string; hex: string }[] = [
  { name: 'ทะเลสาบ', hex: '#24726D' },
  { name: 'คราม', hex: '#4256B8' },
  { name: 'ม่วงอะเมทิสต์', hex: '#7A4FB0' },
  { name: 'อิฐ', hex: '#B0524F' },
  { name: 'อำพันเข้ม', hex: '#9A6A12' },
  { name: 'หินชนวน', hex: '#3F5965' },
]
export const DEFAULT_ACCENT = ACCENTS[0].hex
export const GLASS_MIN = 0.25
export const GLASS_MAX = 0.8
export const DEFAULT_THEME: ThemeSettings = { theme: 'light', accent: DEFAULT_ACCENT, glass_opacity: 0.5 }

/** สีที่ไม่อยู่ใน 6 สี (เช่นค่าเริ่มต้นเดิมใน DB) → สีหลักเริ่มต้น */
export function normalizeAccent(hex: string | undefined | null): string {
  const up = (hex ?? '').toUpperCase()
  return ACCENTS.find((a) => a.hex.toUpperCase() === up)?.hex ?? DEFAULT_ACCENT
}

export function clampGlass(n: number): number {
  if (!Number.isFinite(n)) return DEFAULT_THEME.glass_opacity
  return Math.min(GLASS_MAX, Math.max(GLASS_MIN, Math.round(n * 100) / 100))
}

export function resolveTheme(choice: ThemeChoice, prefersDark: boolean): ResolvedTheme {
  if (choice === 'auto') return prefersDark ? 'dark' : 'light'
  return choice
}

/** ธีมมืด: alpha × 0.25 บนพื้นขาว (CLAUDE.md §5) */
export function glassAlphaFor(resolved: ResolvedTheme, opacity: number): number {
  const a = clampGlass(opacity)
  return resolved === 'dark' ? Math.round(a * 0.25 * 1000) / 1000 : a
}

export function parseThemeSettings(raw: Partial<ThemeSettings> | null | undefined): ThemeSettings {
  const t = raw?.theme
  return {
    theme: t === 'light' || t === 'dark' || t === 'auto' ? t : DEFAULT_THEME.theme,
    accent: normalizeAccent(raw?.accent),
    glass_opacity: clampGlass(raw?.glass_opacity ?? DEFAULT_THEME.glass_opacity),
  }
}

/* ---------- store (อ่านจาก localStorage ก่อนโหลด profile กันกระพริบ) ---------- */
const STORAGE_KEY = 'quest-life.theme'

function load(): ThemeSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) return parseThemeSettings(JSON.parse(raw) as Partial<ThemeSettings>)
  } catch {
    /* ใช้ค่าเริ่มต้น */
  }
  return DEFAULT_THEME
}

let current: ThemeSettings = DEFAULT_THEME
let prefersDark = false
let resolved: ResolvedTheme = 'light'
const listeners = new Set<() => void>()
let mq: MediaQueryList | null = null

function applyToDom() {
  resolved = resolveTheme(current.theme, prefersDark)
  const root = document.documentElement
  root.dataset.theme = resolved
  root.style.setProperty('--accent', current.accent)
  root.style.setProperty('--glass-alpha', String(glassAlphaFor(resolved, current.glass_opacity)))
  root.style.colorScheme = resolved
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', current.accent)
  listeners.forEach((l) => l())
}

/** เรียกครั้งเดียวก่อน render: ตั้งค่าจาก localStorage + ฟังการเปลี่ยนธีมของเครื่อง */
export function initTheme() {
  current = load()
  if (typeof window.matchMedia === 'function') {
    mq = window.matchMedia('(prefers-color-scheme: dark)')
    prefersDark = mq.matches
    mq.addEventListener('change', (e) => {
      prefersDark = e.matches
      applyToDom()
    })
  }
  applyToDom()
}

/** ตั้งค่าธีมทันที (ไม่รอ server) และจำไว้ในเครื่อง */
export function setTheme(next: Partial<ThemeSettings>) {
  current = parseThemeSettings({ ...current, ...next })
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(current))
  } catch {
    /* ไม่เป็นไร */
  }
  applyToDom()
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}
export function useThemeSettings(): ThemeSettings {
  return useSyncExternalStore(subscribe, () => current)
}
export function useResolvedTheme(): ResolvedTheme {
  return useSyncExternalStore(subscribe, () => resolved)
}
