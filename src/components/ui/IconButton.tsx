import type { ButtonHTMLAttributes } from 'react'

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** บังคับ: ปุ่มไอคอนต้องมีชื่อภาษาไทย */
  'aria-label': string
}

export function IconButton({ className = '', type = 'button', children, ...rest }: IconButtonProps) {
  return (
    <button
      type={type}
      className={`press grid h-11 w-11 place-items-center rounded-[12px] border-0 bg-transparent text-[var(--ink-soft)] ${className}`.trim()}
      {...rest}
    >
      {children}
    </button>
  )
}
