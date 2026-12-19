import { ICON_PATHS, Icon, type IconName } from '../../components/ui'
import { areaColor } from './types'

/** ช่องไอคอนของด้าน (พื้นสีโปร่ง ไอคอนสีของด้าน) */
export function AreaTile({ icon, color, size = 40 }: { icon: string; color: string; size?: number }) {
  const c = areaColor(color)
  return (
    <span aria-hidden="true" className="grid flex-none place-items-center rounded-[12px]" style={{ width: size, height: size, background: `${c}22`, color: c }}>
      <Icon name={(icon in ICON_PATHS ? icon : 'target') as IconName} size={Math.round(size * 0.5)} />
    </span>
  )
}
