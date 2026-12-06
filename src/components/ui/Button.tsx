import type { ButtonHTMLAttributes } from 'react'

type Variant = 'primary' | 'secondary' | 'danger'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  /** กำลังรอ response: disable ปุ่ม กันกดรัว */
  loading?: boolean
}

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-[var(--accent)] text-white border-0',
  secondary: 'bg-[var(--surface)] text-[var(--ink)] border border-[var(--line)]',
  danger: 'bg-[var(--danger)] text-white border-0',
}

export function Button({ variant = 'primary', loading = false, disabled, className = '', type = 'button', children, ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`press inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[14px] px-4 text-[15px] font-semibold ${VARIANTS[variant]} ${className}`.trim()}
      {...rest}
    >
      {children}
    </button>
  )
}
