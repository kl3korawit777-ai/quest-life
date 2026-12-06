import { useId, type InputHTMLAttributes, type ReactNode } from 'react'

interface FieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  label: string
  error?: string | null
  hint?: string
  /** ปุ่มท้ายช่อง เช่น แสดง/ซ่อนรหัสผ่าน (กว้าง 44px) */
  trailing?: ReactNode
}

export function Field({ label, error, hint, trailing, className = '', ...rest }: FieldProps) {
  const id = useId()
  const errId = `${id}-err`
  const hintId = `${id}-hint`
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          className={`field ${trailing ? 'pr-14' : ''} ${className}`.trim()}
          aria-invalid={error ? true : undefined}
          aria-describedby={[error ? errId : null, hint ? hintId : null].filter(Boolean).join(' ') || undefined}
          style={error ? { borderColor: '#b04a4a' } : undefined}
          {...rest}
        />
        {trailing && <div className="absolute right-0.5 top-0.5">{trailing}</div>}
      </div>
      {hint && (
        <span id={hintId} className="text-[13px] text-[var(--ink-soft)]">
          {hint}
        </span>
      )}
      {error && (
        <p id={errId} role="alert" className="m-0 text-[13px] font-semibold text-[var(--danger)]">
          {error}
        </p>
      )}
    </div>
  )
}
