interface SwitchProps {
  checked: boolean
  onChange: (checked: boolean) => void
  'aria-label': string
  disabled?: boolean
}

export function Switch({ checked, onChange, disabled, ...rest }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={rest['aria-label']}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="press relative h-[44px] w-[60px] flex-none border-0 bg-transparent"
    >
      <span
        aria-hidden="true"
        className="absolute left-0 top-1/2 h-[28px] w-[52px] -translate-y-1/2 rounded-full transition-colors"
        style={{ background: checked ? 'var(--accent)' : 'var(--track-strong)' }}
      />
      <span
        aria-hidden="true"
        className="absolute top-1/2 h-[22px] w-[22px] -translate-y-1/2 rounded-full bg-white shadow transition-[left]"
        style={{ left: checked ? 27 : 3 }}
      />
    </button>
  )
}
