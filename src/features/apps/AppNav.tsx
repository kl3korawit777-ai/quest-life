import { Icon } from '../../components/ui'
import { AppBadge } from './AppBadge'
import { linkHref } from './url'
import { useAppLinks } from './useAppLinks'

/** รายการ "แอปของฉัน" ใต้เมนูหลัก — ไม่แสดงเลยตอนโหลด/ผิดพลาด/ยังไม่มีแอป */
export function AppNav() {
  const links = useAppLinks()
  if (!links.data?.length) return null
  return (
    <div role="group" aria-labelledby="apps-nav-h" className="flex flex-col gap-2 border-t border-[color-mix(in_srgb,var(--ink)_10%,transparent)] pt-3">
      <span id="apps-nav-h" className="px-2 text-sm text-[var(--ink-soft)]">
        แอปของฉัน
      </span>
      <ul className="m-0 flex list-none flex-row flex-wrap gap-1.5 p-0 lg:flex-col">
        {links.data.map((a) => (
          <li key={a.id} className="flex min-w-0 flex-[1_1_150px] lg:flex-none">
            <a
              href={linkHref(a.url)}
              target="_blank"
              rel="noopener noreferrer"
              className="press flex min-h-[44px] w-full min-w-0 items-center gap-3 rounded-[14px] px-3 text-[15px] font-medium text-[var(--ink)] no-underline"
            >
              <AppBadge icon={a.icon_key} color={a.color} size={28} />
              <span className="min-w-0 flex-1 truncate">{a.title}</span>
              <Icon name="external" size={14} className="flex-none text-[var(--ink-soft)]" />
              <span className="sr-only"> (เปิดในแท็บใหม่)</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}
