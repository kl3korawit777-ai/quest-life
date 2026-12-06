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
      <div className="relative flex min-h-screen flex-col lg:flex-row lg:items-start">
        <nav
          aria-label="เมนูหลัก"
          className="glass box-border flex w-full flex-none flex-col gap-[18px] rounded-b-[28px] rounded-t-none border-l-0 border-t-0 px-4 py-5 lg:sticky lg:top-0 lg:h-screen lg:w-[264px] lg:overflow-y-auto lg:rounded-b-none lg:rounded-l-none lg:rounded-r-[28px] lg:border-b-0"
        >
          <div className="flex items-center gap-2.5 px-2">
            <Logo size={30} />
            <span className="text-[21px] font-bold tracking-tight">Quest Life</span>
          </div>
          <div className="flex flex-row flex-wrap gap-1.5 lg:flex-col lg:gap-2">
            {NAV_ITEMS.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.to === '/'}
                className={({ isActive }) =>
                  `press flex min-h-[52px] flex-[1_1_150px] items-center gap-3 rounded-[16px] px-4 text-base no-underline lg:flex-none ${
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
        <main className="box-border flex min-w-0 flex-1 flex-col gap-5 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </Sky>
  )
}
