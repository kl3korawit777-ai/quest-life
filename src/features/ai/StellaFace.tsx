export type StellaMood = 'idle' | 'think' | 'happy' | 'rest'

const STAR = 'M50 7C59 29 71 41 93 50C71 59 59 71 50 93C41 71 29 59 7 50C29 41 41 29 50 7Z'
const INK = '#13303A'
const SPARKS = [
  { x: 12, y: 16, delay: '0s' },
  { x: 90, y: 24, delay: '0.8s' },
  { x: 82, y: 86, delay: '1.6s' },
]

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
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" className={`stella stella-${mood}`}>
      {SPARKS.map((s) => (
        <g key={s.delay} transform={`translate(${s.x} ${s.y})`}>
          <path className="stella-spark" style={{ animationDelay: s.delay }} d="M0-7C1-2 2-1 7 0C2 1 1 2 0 7C-1 2-2 1-7 0C-2-1-1-2 0-7Z" fill="#E9A23B" />
        </g>
      ))}
      {mood === 'rest' && (
        <g fill="#5B6FD1" fontSize="14" fontWeight="700">
          <text className="stella-zzz" x="72" y="24">z</text>
          <text className="stella-zzz" style={{ animationDelay: '1.5s' }} x="80" y="14">z</text>
        </g>
      )}
      <g className="stella-face">
      <g className="stella-body">
      <path d={STAR} fill="#F6C25B" stroke="#E9A23B" strokeWidth="7" strokeLinejoin="round" />
      {mood === 'idle' && (
        <g className="stella-eyes">
          <Eye x={42} y={49} />
          <Eye x={58} y={49} />
        </g>
      )}
      {mood === 'think' && (
        <g className="stella-eyes">
          <Eye x={44} y={45} />
          <Eye x={60} y={45} />
        </g>
      )}
      <path d={LINES[mood]} fill="none" stroke={INK} strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="34" cy="56" r="3.6" fill="#E9785B" opacity=".55" />
      <circle cx="66" cy="56" r="3.6" fill="#E9785B" opacity=".55" />
      </g>
      </g>
    </svg>
  )
}
