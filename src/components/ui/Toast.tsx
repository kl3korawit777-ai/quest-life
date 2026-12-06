import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'

interface ToastItem {
  id: number
  message: string
  tone: 'info' | 'error'
}

interface ToastApi {
  show: (message: string, tone?: 'info' | 'error') => void
}

const ToastContext = createContext<ToastApi>({ show: () => undefined })

export function ToastProvider({ children, durationMs = 4000 }: { children: ReactNode; durationMs?: number }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const nextId = useRef(0)

  const show = useCallback<ToastApi['show']>(
    (message, tone = 'info') => {
      const id = ++nextId.current
      setItems((cur) => [...cur, { id, message, tone }])
      setTimeout(() => setItems((cur) => cur.filter((t) => t.id !== id)), durationMs)
    },
    [durationMs],
  )

  const api = useMemo(() => ({ show }), [show])

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4">
        {items.map((t) => (
          <div
            key={t.id}
            role={t.tone === 'error' ? 'alert' : 'status'}
            className="glass pointer-events-auto max-w-md rounded-[16px] px-4 py-3 text-sm font-semibold"
            style={{ color: t.tone === 'error' ? 'var(--danger)' : 'var(--ink)' }}
          >
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export const useToast = () => useContext(ToastContext)
