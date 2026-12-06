import type { CSSProperties, ElementType, HTMLAttributes } from 'react'

interface GlassProps extends HTMLAttributes<HTMLElement> {
  as?: ElementType
  /** px — แผงใหญ่ 28, หน้าเข้าสู่ระบบ 32 */
  radius?: number
  /** ใช้การ์ดย่อยข้างใน (.pane) แทนกระจก */
  pane?: boolean
}

export function Glass({ as: Tag = 'div', radius, pane = false, className = '', style, ...rest }: GlassProps) {
  const merged: CSSProperties = { borderRadius: radius ?? (pane ? 18 : 28), ...style }
  return <Tag className={`${pane ? 'pane' : 'glass'} ${className}`.trim()} style={merged} {...rest} />
}
