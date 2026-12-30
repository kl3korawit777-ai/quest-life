import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Button, Dialog, Field, Glass, Icon, Segmented, Switch } from '../../components/ui'
import { supabase } from '../../lib/supabase'
import { ACCENTS, GLASS_MAX, GLASS_MIN, glassAlphaFor, setTheme, useResolvedTheme, useThemeSettings, type ThemeChoice } from '../../lib/theme'
import { AiSection } from '../ai/AiSection'
import { InboxSection } from '../inbox/InboxSection'
import { AppLinksSection } from '../apps/AppLinksSection'
import { useAuth } from '../auth/AuthProvider'
import { CategoriesSection } from './CategoriesSection'
import { DEFAULT_DIFFICULTY_COINS, useProfile, useProfileSaver, type DayStart } from './useProfile'

const THEMES = [
  { value: 'light', label: 'สว่าง' },
  { value: 'dark', label: 'มืด' },
  { value: 'auto', label: 'ตามเครื่อง' },
] as const
const DAY_STARTS: { value: DayStart; label: string }[] = [
  { value: '00:00', label: 'เที่ยงคืน 00:00' },
  { value: '02:00', label: 'ตี 2 (02:00)' },
  { value: '04:00', label: 'ตี 4 (04:00)' },
  { value: '05:00', label: 'ตี 5 (05:00)' },
]
const DIFFS = [
  { key: 'easy', label: 'ง่าย' },
  { key: 'mid', label: 'ปานกลาง' },
  { key: 'hard', label: 'ยาก' },
] as const

export function SettingsPage() {
  const queryClient = useQueryClient()
  const { session } = useAuth()
  const profile = useProfile()
  const themeSettings = useThemeSettings()
  const resolved = useResolvedTheme()
  const { save, status, error } = useProfileSaver()

  const settings = profile.data?.settings
  const [name, setName] = useState('')
  const [coins, setCoins] = useState<Record<'easy' | 'mid' | 'hard', string>>({ easy: '5', mid: '10', hard: '20' })
  const [pendingDayStart, setPendingDayStart] = useState<DayStart | null>(null)
  const [signingOut, setSigningOut] = useState(false)

  // เติมฟอร์มครั้งแรกที่โหลด profile
  const loaded = !!profile.data
  useEffect(() => {
    if (!profile.data) return
    setName(profile.data.display_name)
    const d = profile.data.settings.difficulty_coins ?? DEFAULT_DIFFICULTY_COINS
    setCoins({ easy: String(d.easy), mid: String(d.mid), hard: String(d.hard) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded])

  function changeTheme(patch: Partial<{ theme: ThemeChoice; accent: string; glass_opacity: number }>) {
    setTheme(patch)
    save({ settings: patch })
  }

  function changeCoins(key: 'easy' | 'mid' | 'hard', raw: string) {
    const next = { ...coins, [key]: raw }
    setCoins(next)
    const n = Number(raw)
    if (raw.trim() === '' || !Number.isInteger(n) || n < 0 || n > 1000) return
    const all = { easy: Number(next.easy), mid: Number(next.mid), hard: Number(next.hard) }
    if (Object.values(all).every((v) => Number.isInteger(v) && v >= 0 && v <= 1000)) save({ settings: { difficulty_coins: all } })
  }

  function changeName(v: string) {
    setName(v)
    const t = v.trim()
    if (t.length >= 1 && t.length <= 40) save({ display_name: t })
  }

  function confirmDayStart() {
    if (!pendingDayStart) return
    save({ settings: { day_start: pendingDayStart } }, true)
    setPendingDayStart(null)
    // "วันนี้" เปลี่ยนตามเวลาใหม่ → ทุกหน้าที่อิงวันต้องโหลดใหม่
    window.setTimeout(() => void queryClient.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'profile' }), 900)
  }

  async function signOut() {
    setSigningOut(true)
    await supabase.auth.signOut()
  }

  const accent = themeSettings.accent
  const glass = themeSettings.glass_opacity
  const dark = resolved === 'dark'
  const previewAlpha = glassAlphaFor(resolved, glass)
  const email = session?.user.email ?? ''
  const initial = (name || profile.data?.display_name || '?').trim().charAt(0)
  const refund = settings?.refund_on_untick ?? true

  return (
    <div className="flex flex-wrap items-start gap-5">
      <h1 className="m-0 flex-[1_1_100%] px-1.5 pt-2 text-4xl font-bold tracking-tight">ตั้งค่า</h1>

      <div className="flex min-w-0 flex-[999_1_440px] flex-col gap-5">
        <Glass as="section" aria-labelledby="look-h" className="flex flex-col gap-[18px] p-6">
          <div className="flex items-baseline justify-between gap-2">
            <h2 id="look-h" className="m-0 text-xl font-bold">
              หน้าตา
            </h2>
            <span role="status" className="text-[13px] text-[var(--ink-soft)]">
              {status === 'saving' ? 'กำลังบันทึก…' : status === 'saved' ? 'บันทึกแล้ว' : ''}
            </span>
          </div>
          {error ? (
            <p role="alert" className="m-0 text-sm font-semibold text-[var(--danger)]">
              บันทึกไม่สำเร็จ: {error}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-5">
            <div className="flex flex-[1_1_260px] flex-col gap-[18px]">
              <fieldset className="m-0 border-0 p-0">
                <legend className="mb-2 text-sm font-semibold">ธีม</legend>
                <Segmented options={THEMES} value={themeSettings.theme} onChange={(v) => changeTheme({ theme: v })} aria-label="ธีม" />
              </fieldset>
              <fieldset className="m-0 border-0 p-0">
                <legend className="mb-2 text-sm font-semibold">สีหลัก</legend>
                <div className="flex flex-wrap gap-2">
                  {ACCENTS.map((a) => (
                    <button
                      key={a.hex}
                      type="button"
                      aria-pressed={accent === a.hex}
                      aria-label={`สีหลัก ${a.name}`}
                      onClick={() => changeTheme({ accent: a.hex })}
                      className="press h-11 w-11 rounded-full"
                      style={{
                        border: `3px solid ${accent === a.hex ? 'var(--ink)' : 'transparent'}`,
                        background: a.hex,
                        boxShadow: 'inset 0 0 0 2px rgba(255,255,255,0.9)',
                      }}
                    />
                  ))}
                </div>
                <div className="mt-3 flex items-center gap-3">
                  <input
                    id="accent-custom"
                    type="color"
                    value={accent.toLowerCase()}
                    onChange={(e) => changeTheme({ accent: e.target.value })}
                    className="h-11 w-14 cursor-pointer rounded-[12px] border border-[var(--line)] bg-transparent p-1"
                  />
                  <label htmlFor="accent-custom" className="text-sm">
                    สีกำหนดเอง <span className="num text-[var(--ink-soft)]">{accent.toUpperCase()}</span>
                  </label>
                </div>
              </fieldset>
              <div className="flex flex-col gap-2">
                <label htmlFor="glass-r" className="text-sm font-semibold">
                  ความทึบของกระจก <span className="num font-normal text-[var(--ink-soft)]">{Math.round(glass * 100)}%</span>
                </label>
                <input
                  id="glass-r"
                  type="range"
                  min={GLASS_MIN * 100}
                  max={GLASS_MAX * 100}
                  step={5}
                  value={Math.round(glass * 100)}
                  onChange={(e) => changeTheme({ glass_opacity: Number(e.target.value) / 100 })}
                  className="h-7 w-full"
                  style={{ accentColor: accent }}
                />
              </div>
            </div>
            <div className="flex flex-[1_1_240px] flex-col gap-2">
              <span className="text-sm font-semibold">ตัวอย่าง</span>
              <div
                className="relative flex min-h-[200px] flex-1 flex-col justify-end overflow-hidden rounded-[22px] p-[18px]"
                style={{ background: dark ? 'linear-gradient(180deg, #1B2742 0%, #2A3B57 100%)' : 'linear-gradient(180deg, #B9CFDF 0%, #EBE9EE 100%)' }}
              >
                <div
                  aria-hidden="true"
                  className="absolute -right-10 -top-10 h-[200px] w-[200px] rounded-full"
                  style={{ background: dark ? 'radial-gradient(circle, rgba(190,205,255,0.35), rgba(190,205,255,0) 65%)' : 'radial-gradient(circle, rgba(255,196,110,0.55), rgba(255,196,110,0) 65%)' }}
                />
                <div
                  className="relative flex flex-col gap-2 rounded-[18px] p-3.5 backdrop-blur-md"
                  style={{ background: `rgba(255,255,255,${previewAlpha})`, border: '1px solid var(--glass-edge)', color: 'var(--ink)' }}
                >
                  <span className="text-[13px] text-[var(--ink-soft)]">ชีววิทยา</span>
                  <span className="text-base font-semibold">อ่านชีวะ บทระบบประสาท</span>
                  <div className="h-1.5 overflow-hidden rounded-full bg-[var(--track)]">
                    <div className="h-full w-[38%] bg-[#2E8C86]" />
                  </div>
                  <span className="inline-flex h-[34px] items-center self-start rounded-[10px] px-3.5 text-[13px] font-semibold text-white" style={{ background: accent }}>
                    จับเวลา
                  </span>
                </div>
              </div>
            </div>
          </div>
        </Glass>

        <CategoriesSection />
        <AppLinksSection />
        <AiSection />
        <InboxSection />
      </div>

      <aside className="flex min-w-0 flex-[1_1_320px] flex-col gap-5">
        <Glass as="section" aria-labelledby="acc-h" className="flex flex-col gap-3.5 p-6">
          <h2 id="acc-h" className="m-0 text-xl font-bold">
            บัญชี
          </h2>
          <div className="flex items-center gap-3">
            <span aria-hidden="true" className="grid h-[52px] w-[52px] place-items-center rounded-full text-[22px] font-bold text-white" style={{ background: accent }}>
              {initial}
            </span>
            <div className="flex min-w-0 flex-col">
              <span className="truncate text-base font-semibold">{name || profile.data?.display_name}</span>
              <span className="truncate text-sm text-[var(--ink-soft)]">{email}</span>
            </div>
          </div>
          <Field label="ชื่อที่แสดง" value={name} maxLength={40} onChange={(e) => changeName(e.target.value)} />
          <Button variant="secondary" loading={signingOut} onClick={() => void signOut()}>
            <Icon name="logout" />
            ออกจากระบบ
          </Button>
        </Glass>

        <Glass as="section" aria-labelledby="rule-h" className="flex flex-col gap-3.5 p-6">
          <h2 id="rule-h" className="m-0 text-xl font-bold">
            กติกา Coins
          </h2>
          <fieldset className="m-0 border-0 p-0">
            <legend className="mb-2 text-sm font-semibold">Coins เริ่มต้นตามความยาก</legend>
            <div className="grid grid-cols-3 gap-2">
              {DIFFS.map((d) => (
                <label key={d.key} className="flex flex-col gap-1 text-[13px] text-[var(--ink-soft)]">
                  {d.label}
                  <input
                    className="field num"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={1000}
                    value={coins[d.key]}
                    onChange={(e) => changeCoins(d.key, e.target.value)}
                  />
                </label>
              ))}
            </div>
          </fieldset>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="dstart" className="text-sm font-semibold">
              เริ่มวันใหม่ตอน
            </label>
            <select
              id="dstart"
              className="field"
              value={settings?.day_start ?? '04:00'}
              onChange={(e) => {
                const v = e.target.value as DayStart
                if (v !== (settings?.day_start ?? '04:00')) setPendingDayStart(v)
              }}
            >
              {DAY_STARTS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            <span className="text-[13px] text-[var(--ink-soft)]">ถ้าอ่านหนังสือเลยเที่ยงคืน เควสยังนับเป็นของวันเดิมจนถึงเวลานี้</span>
          </div>
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-3">
              <span id="refund-l" className="flex-1 text-[15px]">
                ยกเลิกติ๊กแล้วคืน Coins อัตโนมัติ
              </span>
              <Switch checked={refund} aria-label="ยกเลิกติ๊กแล้วคืน Coins อัตโนมัติ" onChange={(v) => save({ settings: { refund_on_untick: v } })} />
            </div>
            {!refund ? (
              <p role="status" className="m-0 text-[13px] text-[var(--ink-soft)]">
                ยกเลิกติ๊กจะไม่คืน Coins และติ๊กใหม่จะไม่ได้ Coins ซ้ำ
              </p>
            ) : null}
          </div>
        </Glass>
      </aside>

      <Dialog open={pendingDayStart !== null} title="เปลี่ยนเวลาเริ่มวันใหม่" onClose={() => setPendingDayStart(null)}>
        <p className="m-0 mb-4 text-[15px]">วันนี้จะเปลี่ยนตามเวลาใหม่ทันที บันทึกเก่าไม่ย้าย</p>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setPendingDayStart(null)}>
            ยกเลิก
          </Button>
          <Button onClick={confirmDayStart}>เปลี่ยนเวลา</Button>
        </div>
      </Dialog>
    </div>
  )
}
