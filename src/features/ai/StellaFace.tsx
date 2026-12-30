export type StellaMood = 'idle' | 'think' | 'happy' | 'rest'

const STAR = 'M50 7C59 29 71 41 93 50C71 59 59 71 50 93C41 71 29 59 7 50C29 41 41 29 50 7Z'
const INK = '#13303A'

function Eye({ x, y }: { x: number; y: number }) {
  return (
    <>
      <ellipse cx={x} cy={y} rx="3.4" ry="4.6" fill={INK} />
      <circle cx={x + 1.2} cy={y - 1.6} r="1.2" fill="#fff" />
    </>
  )
}

const LINES: Record<StellaMood, string> = {
  idle: 'M45 58q5 4 10 0',
  think: 'M46 60h8',
  happy: 'M37 50q5-7 10 0M53 50q5-7 10 0M43 57q7 9 14 0',
  rest: 'M37 49q5 4 10 0M53 49q5 4 10 0M46 60q4 2 8 0',
}

/** หน้า Stella (ตกแต่ง: ปุ่มที่ใช้ต้องมี aria-label เอง) */
export function StellaFace({ mood = 'idle', size = 48 }: { mood?: StellaMood; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <path d={STAR} fill="#F6C25B" stroke="#E9A23B" strokeWidth="7" strokeLinejoin="round" />
      {mood === 'idle' && (
        <>
          <Eye x={42} y={49} />
          <Eye x={58} y={49} />
        </>
      )}
      {mood === 'think' && (
        <>
          <Eye x={44} y={45} />
          <Eye x={60} y={45} />
        </>
      )}
      <path d={LINES[mood]} fill="none" stroke={INK} strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="34" cy="56" r="3.6" fill="#E9785B" opacity=".55" />
      <circle cx="66" cy="56" r="3.6" fill="#E9785B" opacity=".55" />
    </svg>
  )
}
