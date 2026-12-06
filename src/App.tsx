import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './lib/auth'
import Login from './routes/Login'
import Home from './routes/Home'

function RequireAuth({ children }: { children: JSX.Element }) {
  const { session } = useAuth()
  if (session === undefined) return <p className="p-6 text-center text-slate-500">กำลังโหลด…</p>
  if (!session) return <Navigate to="/login" replace />
  return children
}

// HashRouter: GitHub Pages ไม่รองรับ path routing ของ SPA
export default function App() {
  return (
    <AuthProvider>
      <HashRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/" element={<RequireAuth><Home /></RequireAuth>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </HashRouter>
    </AuthProvider>
  )
}
