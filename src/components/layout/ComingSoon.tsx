import { Glass } from '../ui'

/** หน้าที่ยังไม่ถึง phase: แผงกระจก "เร็ว ๆ นี้" พร้อมหัวข้อหน้า */
export function ComingSoon({ title }: { title: string }) {
  return (
    <>
      <header className="px-1.5 pt-2">
        <h1 className="m-0 text-[40px] font-bold leading-[1.15] tracking-tight">{title}</h1>
      </header>
      <Glass as="section" aria-label={`${title} เร็ว ๆ นี้`} className="p-6">
        <p role="status" className="m-0 text-base text-[var(--ink-soft)]">
          เร็ว ๆ นี้
        </p>
      </Glass>
    </>
  )
}
