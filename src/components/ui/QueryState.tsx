import { Button } from './Button'

/** กล่องกระจกจางระหว่างโหลด (ปิดแอนิเมชันเมื่อ reduced motion ผ่าน CSS ส่วนกลาง) */
export function Skeleton({ rows = 3, label = 'กำลังโหลด' }: { rows?: number; label?: string }) {
  return (
    <div role="status" aria-label={label} className="flex flex-col gap-2.5">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} aria-hidden="true" className="skeleton h-[52px] rounded-[16px]" />
      ))}
    </div>
  )
}

/** ข้อความผิดพลาด + ปุ่ม "ลองใหม่" */
export function QueryError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <p role="alert" className="m-0 flex-1 text-[15px] font-semibold text-[var(--danger)]">
        {message}
      </p>
      <Button variant="secondary" onClick={onRetry}>
        ลองใหม่
      </Button>
    </div>
  )
}
