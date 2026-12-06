import { createHashRouter, Navigate } from 'react-router-dom'
import { AppShell } from './components/layout/AppShell'
import { CalendarPage } from './features/calendar/CalendarPage'
import { ComingSoon } from './components/layout/ComingSoon'
import { RequireAuth } from './features/auth/RequireAuth'
import { LoginPage } from './features/auth/LoginPage'
import { TodayPage } from './features/today/TodayPage'
import { QuestsPage } from './features/quests/QuestsPage'
import { RewardsPage } from './features/rewards/RewardsPage'
import { SettingsPage } from './features/settings/SettingsPage'

// HashRouter: GitHub Pages ไม่รองรับ path routing ของ SPA
export const router = createHashRouter([
  { path: '/login', element: <LoginPage /> },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppShell />,
        children: [
          { path: '/', element: <TodayPage /> },
          { path: '/calendar', element: <CalendarPage /> },
          { path: '/quests', element: <QuestsPage /> },
          { path: '/goals', element: <ComingSoon title="เป้าหมาย" /> },
          { path: '/rewards', element: <RewardsPage /> },
          { path: '/board', element: <ComingSoon title="กระดาน" /> },
          { path: '/stats', element: <ComingSoon title="สถิติ" /> },
          { path: '/settings', element: <SettingsPage /> },
        ],
      },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
])
