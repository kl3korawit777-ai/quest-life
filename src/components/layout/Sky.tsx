import { useEffect, useRef, type ReactNode } from 'react'
import { skyFor } from '../../lib/sky'
import { useResolvedTheme } from '../../lib/theme'

interface SkyProps {
  /** ความคืบหน้าเควสวันนี้ 0..1 */
  progress: number
  children: ReactNode
}

/** ฉากหลัง: ท้องฟ้า + ดวงอาทิตย์ + แสงเขียวมุมซ้ายล่าง + แสงตามเมาส์ (อัปเดต CSS variable ตรง ไม่ผ่าน React state) */
export function Sky({ progress, children }: SkyProps) {
  const root = useRef<HTMLDivElement>(null)
  const dark = useResolvedTheme() === 'dark'
  const sky = dark
    ? { top: '#1B2742', bottom: '#2A3B57', sunTop: '30%', sunAlpha: 0.35 }
    : skyFor(progress)

  useEffect(() => {
    const el = root.current
    if (!el) return
    const move = (e: PointerEvent) => {
      const b = el.getBoundingClientRect()
      el.style.setProperty('--mx', `${e.clientX - b.left}px`)
      el.style.setProperty('--my', `${e.clientY - b.top}px`)
    }
    el.addEventListener('pointermove', move)
    return () => el.removeEventListener('pointermove', move)
  }, [])

  return (
    <div
      ref={root}
      className="relative min-h-screen overflow-hidden"
      style={{
        ['--mx' as string]: '70%',
        ['--my' as string]: '20%',
        background: `linear-gradient(180deg, ${sky.top} 0%, ${sky.bottom} 100%)`,
        transition: 'background 1.4s ease',
      }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute rounded-full"
        style={{
          left: '58%',
          top: sky.sunTop,
          width: 620,
          height: 620,
          marginLeft: -310,
          marginTop: -310,
          background: dark
            ? 'radial-gradient(circle, rgba(190,205,255,0.35) 0%, rgba(190,205,255,0.12) 38%, rgba(190,205,255,0) 68%)'
            : `radial-gradient(circle, rgba(255,196,110,${sky.sunAlpha}) 0%, rgba(255,214,150,0.18) 38%, rgba(255,214,150,0) 68%)`,
          transition: 'top 1.6s cubic-bezier(.2,.8,.2,1), background 1.6s ease',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute rounded-full"
        style={{
          left: -160,
          bottom: -220,
          width: 760,
          height: 520,
          background: 'radial-gradient(closest-side, rgba(82,168,160,0.42), rgba(82,168,160,0))',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            `radial-gradient(340px circle at var(--mx) var(--my), rgba(255,255,255,${dark ? 0.12 : 0.55}), rgba(255,255,255,0) 70%)`,
        }}
      />
      {children}
    </div>
  )
}
