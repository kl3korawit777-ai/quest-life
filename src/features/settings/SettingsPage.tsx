import { Glass } from '../../components/ui'
import { CategoriesSection } from './CategoriesSection'

export function SettingsPage() {
  return (
    <>
      <header className="px-1.5 pt-2">
        <h1 className="m-0 text-[40px] font-bold leading-[1.15] tracking-tight">ตั้งค่า</h1>
      </header>
      <CategoriesSection />
      <Glass as="section" aria-label="ตั้งค่าอื่น ๆ เร็ว ๆ นี้" className="p-6">
        <p role="status" className="m-0 text-base text-[var(--ink-soft)]">
          ธีม สีเน้น ความโปร่งของกระจก และ Coins ตามความยาก — เร็ว ๆ นี้
        </p>
      </Glass>
    </>
  )
}
