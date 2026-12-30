import { createHashRouter, Navigate } from 'react-router-dom'
import { AppShell } from './components/layout/AppShell'
import { CalendarPage } from './features/calendar/CalendarPage'
import { StatsPage } from './features/stats/StatsPage'
import { BoardPage } from './features/board/BoardPage'
import { GoalsPage } from './features/goals/GoalsPage'
import { RequireAuth } from './features/auth/RequireAuth'
import { LoginPage } from './features/auth/LoginPage'
import { TodayPage } from './features/today/TodayPage'
import { QuestsPage } from './features/quests/QuestsPage'
import { RewardsPage } from './features/rewards/RewardsPage'
import { HealthPage } from './features/health/HealthPage'
import { CvPage } from './features/cv/CvPage'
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
          { path: '/goals', element: <GoalsPage /> },
          { path: '/rewards', element: <RewardsPage /> },
          { path: '/board', element: <BoardPage /> },
          { path: '/stats', element: <StatsPage /> },
          { path: '/health', element: <HealthPage /> },
          { path: '/cv', element: <CvPage /> },
          { path: '/settings', element: <SettingsPage /> },
        ],
      },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
])
