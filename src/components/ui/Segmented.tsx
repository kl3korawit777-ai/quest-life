interface Option<T extends string> {
  value: T
  label: string
}

interface SegmentedProps<T extends string> {
  options: readonly Option<T>[]
  value: T
  onChange: (value: T) => void
  'aria-label': string
}

export function Segmented<T extends string>({ options, value, onChange, ...rest }: SegmentedProps<T>) {
  return (
    <div role="group" aria-label={rest['aria-label']} className="flex gap-1 rounded-[16px] bg-[rgba(19,48,58,0.08)] p-1">
      {options.map((o) => {
        const on = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.value)}
            className="press h-[42px] flex-1 rounded-[12px] border-0 text-[15px] font-semibold"
            style={{
              color: on ? 'var(--ink)' : 'var(--ink-soft)',
              background: on ? 'rgba(255,255,255,0.92)' : 'transparent',
            }}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
