import { useSyncExternalStore } from 'react'

export type ThemeChoice = 'light' | 'dark' | 'auto'
export type ResolvedTheme = 'light' | 'dark'

export interface ThemeSettings {
  theme: ThemeChoice
  accent: string
  /** 0.25–0.80 (ความทึบกระจกบนธีมสว่าง) */
  glass_opacity: number
}

/** สีหลักสำเร็จรูป 12 สี (ตัวอักษรขาวบนสีเหล่านี้ผ่าน contrast ≥ 4.5:1) */
export const ACCENTS: readonly { name: string; hex: string }[] = [
  { name: 'ทะเลสาบ', hex: '#24726D' },
  { name: 'คราม', hex: '#4256B8' },
  { name: 'ม่วงอะเมทิสต์', hex: '#7A4FB0' },
  { name: 'อิฐ', hex: '#B0524F' },
  { name: 'อำพันเข้ม', hex: '#9A6A12' },
  { name: 'หินชนวน', hex: '#3F5965' },
  { name: 'เขียวป่า', hex: '#2F6B3A' },
  { name: 'น้ำเงินกรมท่า', hex: '#1E4E8C' },
  { name: 'ชมพูกุหลาบ', hex: '#B03A6B' },
  { name: 'ส้มเผา', hex: '#B4532A' },
  { name: 'ม่วงองุ่น', hex: '#5B3A8C' },
  { name: 'แดงเลือดหมู', hex: '#9B2C2C' },
]
export const DEFAULT_ACCENT = ACCENTS[0].hex
export const GLASS_MIN = 0.25
export const GLASS_MAX = 0.8
export const DEFAULT_THEME: ThemeSettings = { theme: 'light', accent: DEFAULT_ACCENT, glass_opacity: 0.5 }

const HEX = /^#[0-9a-fA-F]{6}$/
/** ค่าเริ่มต้นเดิมใน DB (#3B82F6) ถือว่ายังไม่เคยเลือกสี */
const LEGACY_DEFAULT = '#3B82F6'

function luminance(hex: string): number {
  const ch = (i: number) => {
    const v = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * ch(0) + 0.7152 * ch(1) + 0.0722 * ch(2)
}
/** contrast ของตัวอักษรขาวบนสีพื้น */
export function contrastWithWhite(hex: string): number {
  return 1.05 / (luminance(hex) + 0.05)
}
/** ทำให้สีเข้มพอให้ตัวอักษรขาวอ่านได้ (≥ 4.5:1) โดยผสมดำทีละน้อย */
export function ensureContrast(hex: string): string {
  let out = hex.toUpperCase()
  for (let i = 1; i <= 20 && contrastWithWhite(out) < 4.5; i++) {
    const k = 1 - i * 0.05
    const c = (j: number) => Math.round(parseInt(hex.slice(1 + j * 2, 3 + j * 2), 16) * k)
    out = '#' + [0, 1, 2].map((j) => c(j).toString(16).padStart(2, '0')).join('').toUpperCase()
  }
  return out
}

/** สีหลักใด ๆ แบบ #RRGGBB (ปรับให้เข้มพอถ้าอ่านตัวอักษรขาวไม่ชัด); ค่าผิดรูปแบบ/ค่าเดิมของ DB → สีเริ่มต้น */
export function normalizeAccent(hex: string | undefined | null): string {
  if (!hex || !HEX.test(hex) || hex.toUpperCase() === LEGACY_DEFAULT) return DEFAULT_ACCENT
  return ensureContrast(hex)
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
