import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from './AuthProvider'

/** ยังไม่ login → /login */
export function RequireAuth() {
  const { session } = useAuth()
  if (session === undefined) {
    return (
      <p role="status" className="p-6 text-center text-[var(--ink-soft)]">
        กำลังโหลด…
      </p>
    )
  }
  if (!session) return <Navigate to="/login" replace />
  return <Outlet />
}
