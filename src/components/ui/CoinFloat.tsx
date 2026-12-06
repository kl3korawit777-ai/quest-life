export interface CoinFloatItem {
  id: number
  /** เช่น "+15" หรือ "−10" */
  text: string
  /** true = ได้ Coins, false = เสีย */
  gain: boolean
}

/** ข้อความ "+15" ลอยขึ้น 1.3s เหนือยอด Coins — วางใน container ที่ position: relative */
export function CoinFloat({ items }: { items: readonly CoinFloatItem[] }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute left-[150px] top-[44px]">
      {items.map((f) => (
        <div
          key={f.id}
          className="float num absolute left-0 top-0 whitespace-nowrap text-[22px] font-bold"
          style={{ color: f.gain ? '#1f6b66' : '#a14b4b' }}
        >
          {f.text}
        </div>
      ))}
    </div>
  )
}
