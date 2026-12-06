import { NavLink, Outlet } from 'react-router-dom'
import { useEffect } from 'react'
import { Sky } from './Sky'
import { Icon, Logo, type IconName } from '../ui'
import { useProfile } from '../../features/settings/useProfile'
import { setTheme } from '../../lib/theme'
import { useSkyProgress } from './useSkyProgress'

/** เมนู 8 รายการตามลำดับในดีไซน์ (docs/design/Main.dc.html) */
export const NAV_ITEMS: readonly { to: string; label: string; icon: IconName }[] = [
  { to: '/', label: 'วันนี้', icon: 'today' },
  { to: '/calendar', label: 'ปฏิทิน', icon: 'calendar' },
  { to: '/quests', label: 'เควส', icon: 'quest' },
  { to: '/goals', label: 'เป้าหมาย', icon: 'goal' },
  { to: '/rewards', label: 'รางวัล', icon: 'reward' },
  { to: '/board', label: 'กระดาน', icon: 'board' },
  { to: '/stats', label: 'สถิติ', icon: 'stats' },
  { to: '/settings', label: 'ตั้งค่า', icon: 'settings' },
]

export function AppShell() {
  const progress = useSkyProgress()
  const profile = useProfile()
  const s = profile.data?.settings
  // ธีมของบัญชีนี้ (ซิงก์ข้ามเครื่อง) ทับค่าที่จำไว้ในเครื่อง
  useEffect(() => {
    if (s) setTheme({ theme: s.theme, accent: s.accent, glass_opacity: s.glass_opacity })
  }, [s?.theme, s?.accent, s?.glass_opacity]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Sky progress={progress}>
      <div className="relative mx-auto box-border flex max-w-[1340px] flex-wrap items-start gap-5 p-6">
        <nav
          aria-label="เมนูหลัก"
          className="glass box-border flex max-w-full flex-[1_1_200px] flex-col gap-[18px] rounded-[28px] px-3.5 py-5"
        >
          <div className="flex items-center gap-2.5 px-2">
            <Logo size={30} />
            <span className="text-[19px] font-bold tracking-tight">Quest Life</span>
          </div>
          <div className="flex flex-row flex-wrap gap-1.5">
            {NAV_ITEMS.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.to === '/'}
                className={({ isActive }) =>
                  `press flex min-h-[44px] flex-[1_1_150px] items-center gap-2.5 rounded-[14px] px-3.5 text-[15px] no-underline ${
                    isActive ? 'bg-[var(--accent)] font-bold text-white' : 'bg-transparent font-medium text-[var(--ink)]'
                  }`
                }
              >
                <Icon name={n.icon} />
                {n.label}
              </NavLink>
            ))}
          </div>
        </nav>
        <main className="flex min-w-0 flex-[999_1_560px] flex-col gap-5">
          <Outlet />
        </main>
      </div>
    </Sky>
  )
}
