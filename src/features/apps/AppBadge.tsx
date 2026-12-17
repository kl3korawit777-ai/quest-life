import { Icon } from '../../components/ui'
import type { AppIconKey } from './useAppLinks'

/** ช่องไอคอนพื้นสีโปร่งของแอป */
export function AppBadge({ icon, color, size = 40 }: { icon: AppIconKey; color: string; size?: number }) {
  return (
    <span
      aria-hidden="true"
      className="grid flex-none place-items-center rounded-[12px]"
      style={{ width: size, height: size, background: `${color}22`, color }}
    >
      <Icon name={icon} size={Math.round(size * 0.55)} />
    </span>
  )
}
