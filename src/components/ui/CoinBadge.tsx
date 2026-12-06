import { formatNumber } from '../../lib/format'

export function CoinIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" aria-hidden="true">
      <circle cx="7" cy="7" r="6" fill="var(--coin)" />
    </svg>
  )
}

/** จุดเหรียญ + จำนวน Coins ตัวเล็ก (ใช้ในการ์ดเควส/งาน) */
export function CoinBadge({ amount, className = '' }: { amount: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 text-[13px] font-semibold ${className}`.trim()}>
      <CoinIcon size={13} />
      <span className="num">{formatNumber(amount)}</span>
    </span>
  )
}
