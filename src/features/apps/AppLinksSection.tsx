import { useState } from 'react'
import { Button, Dialog, Field, Glass, Icon, IconButton } from '../../components/ui'
import { errorMessage } from '../../lib/api/errors'
import { CATEGORY_COLORS } from '../settings/CategoriesSection'
import { AppBadge } from './AppBadge'
import { displayHost, normalizeUrl } from './url'
import { APP_ICONS, linkErrorCode, reorder, useAppLinkMutations, useAppLinks, type AppLink, type AppLinkInput } from './useAppLinks'

const BLANK: AppLinkInput = { title: '', url: '', icon_key: 'globe', color: CATEGORY_COLORS[0].hex }

/** ฟอร์มเพิ่ม/แก้ใช้ตัวเดียวกัน; คืน true จาก onSubmit = บันทึกแล้ว ให้ล้างฟอร์ม */
function LinkForm({
  initial,
  submitLabel,
  busy,
  onSubmit,
  onCancel,
}: {
  initial: AppLinkInput
  submitLabel: string
  busy: boolean
  onSubmit: (value: AppLinkInput) => Promise<boolean>
  onCancel?: () => void
}) {
  const [value, setValue] = useState(initial)
  const [titleError, setTitleError] = useState<string | null>(null)
  const [urlError, setUrlError] = useState<string | null>(null)
  const set = (patch: Partial<AppLinkInput>) => setValue((v) => ({ ...v, ...patch }))

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const title = value.title.trim()
    const url = normalizeUrl(value.url)
    setTitleError(title ? null : 'ใส่ชื่อแอปก่อน')
    setUrlError(url.ok ? null : url.message)
    if (!title || !url.ok) return
    if (await onSubmit({ ...value, title, url: url.url })) setValue(initial)
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      <Field label="ชื่อแอป" value={value.title} maxLength={40} error={titleError} onChange={(e) => set({ title: e.target.value })} />
      <Field
        label="ลิงก์"
        value={value.url}
        inputMode="url"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        placeholder="https://…github.io/… หรือ apps/ชื่อไฟล์.html"
        error={urlError}
        onChange={(e) => set({ url: e.target.value })}
      />
      <div role="group" aria-label="ไอคอน" className="flex flex-wrap gap-1">
        {APP_ICONS.map((i) => (
          <button
            key={i.key}
            type="button"
            aria-pressed={value.icon_key === i.key}
            aria-label={`ไอคอน${i.label}`}
            onClick={() => set({ icon_key: i.key })}
            className="press grid h-11 w-11 place-items-center rounded-[12px] bg-transparent p-0 text-[var(--ink)]"
            style={{ border: `2px solid ${value.icon_key === i.key ? 'var(--ink)' : 'transparent'}` }}
          >
            <Icon name={i.key} size={20} />
          </button>
        ))}
      </div>
      <div role="group" aria-label="สี" className="flex flex-wrap items-center gap-1">
        {CATEGORY_COLORS.map((k) => (
          <button
            key={k.hex}
            type="button"
            aria-pressed={value.color === k.hex}
            aria-label={`สี${k.name}`}
            onClick={() => set({ color: k.hex })}
            className="grid h-11 w-8 place-items-center border-0 bg-transparent p-0"
          >
            <span className="h-6 w-6 rounded-full" style={{ background: k.hex, outline: value.color === k.hex ? '2px solid var(--ink)' : 'none', outlineOffset: 2 }} />
          </button>
        ))}
      </div>
      <div className="pane flex min-h-[52px] items-center gap-3 px-3" aria-label="ตัวอย่างในเมนู">
        <AppBadge icon={value.icon_key} color={value.color} size={28} />
        <span className="min-w-0 flex-1 truncate text-[15px] font-medium">{value.title.trim() || 'ชื่อแอป'}</span>
        <Icon name="external" size={14} className="text-[var(--ink-soft)]" />
      </div>
      <div className="flex justify-end gap-2">
        {onCancel && (
          <Button variant="secondary" onClick={onCancel}>
            ยกเลิก
          </Button>
        )}
        <Button type="submit" loading={busy}>
          {submitLabel}
        </Button>
      </div>
    </form>
  )
}

export function AppLinksSection() {
  const links = useAppLinks()
  const { add, update, remove, move } = useAppLinkMutations()
  const [editing, setEditing] = useState<AppLink | null>(null)
  const [removing, setRemoving] = useState<AppLink | null>(null)
  const [error, setError] = useState<string | null>(null)
  const list = links.data ?? []

  async function run(action: Promise<unknown>): Promise<boolean> {
    setError(null)
    try {
      await action
      return true
    } catch (e) {
      setError(errorMessage(linkErrorCode(e)))
      return false
    }
  }

  const alert = error && (
    <p role="alert" className="m-0 text-[13px] font-semibold text-[var(--danger)]">
      {error}
    </p>
  )

  return (
    <Glass as="section" aria-labelledby="apps-h" className="flex flex-col gap-3 p-6">
      <h2 id="apps-h" className="m-0 text-xl font-bold">
        แอปของฉัน
      </h2>
      <p className="m-0 text-[15px] text-[var(--ink-soft)]">ลิงก์ไปเว็บแอปอื่นของคุณ จะแสดงใต้เมนูซ้ายและเปิดในแท็บใหม่</p>

      {links.isError && (
        <p role="alert" className="m-0 text-[13px] font-semibold text-[var(--danger)]">
          โหลดรายการแอปไม่สำเร็จ
        </p>
      )}
      {links.isSuccess && list.length === 0 && <p className="pane m-0 p-4 text-[15px] text-[var(--ink-soft)]">ยังไม่มีแอป เพิ่มแอปแรก เช่น พอร์ตหุ้น</p>}

      <ul className="m-0 flex list-none flex-col p-0">
        {list.map((a, i) => (
          <li key={a.id} className="flex min-h-14 flex-wrap items-center gap-2 border-b border-[var(--line-soft)] py-1">
            <AppBadge icon={a.icon_key} color={a.color} />
            <span className="flex min-w-0 flex-[1_1_120px] flex-col">
              <span className="truncate text-base">{a.title}</span>
              <span className="truncate text-[13px] text-[var(--ink-soft)]">{displayHost(a.url)}</span>
            </span>
            <span className="ml-auto flex">
              <IconButton aria-label={`เลื่อน ${a.title} ขึ้น`} disabled={i === 0 || move.isPending} onClick={() => void run(move.mutateAsync(reorder(list, i, -1)))}>
                <Icon name="chevron-left" className="rotate-90" />
              </IconButton>
              <IconButton aria-label={`เลื่อน ${a.title} ลง`} disabled={i === list.length - 1 || move.isPending} onClick={() => void run(move.mutateAsync(reorder(list, i, 1)))}>
                <Icon name="chevron-right" className="rotate-90" />
              </IconButton>
              <IconButton aria-label={`แก้ไข ${a.title}`} onClick={() => { setError(null); setEditing(a) }}>
                <Icon name="edit" />
              </IconButton>
              <IconButton aria-label={`ลบ ${a.title}`} onClick={() => { setError(null); setRemoving(a) }}>
                <Icon name="trash" />
              </IconButton>
            </span>
          </li>
        ))}
      </ul>

      <LinkForm
        initial={BLANK}
        submitLabel="เพิ่มแอป"
        busy={add.isPending}
        onSubmit={(v) => run(add.mutateAsync({ ...v, sort_order: list.length ? Math.max(...list.map((a) => a.sort_order)) + 1 : 0 }))}
      />
      {!editing && !removing && alert}

      <Dialog open={editing !== null} title="แก้ไขแอป" onClose={() => setEditing(null)}>
        {editing && (
          <div className="flex max-h-[70vh] flex-col gap-3 overflow-y-auto p-0.5">
            <LinkForm
              key={editing.id}
              initial={{ title: editing.title, url: editing.url, icon_key: editing.icon_key, color: editing.color }}
              submitLabel="บันทึก"
              busy={update.isPending}
              onCancel={() => setEditing(null)}
              onSubmit={async (v) => {
                const ok = await run(update.mutateAsync({ ...v, id: editing.id }))
                if (ok) setEditing(null)
                return false
              }}
            />
            {alert}
          </div>
        )}
      </Dialog>

      <Dialog open={removing !== null} title={`ลบลิงก์ ${removing?.title ?? ''}?`} onClose={() => setRemoving(null)}>
        <p className="mb-4 mt-0 text-[15px] text-[var(--ink-soft)]">แอปนั้นไม่ได้ถูกลบ แค่เอาออกจากเมนู</p>
        {alert}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setRemoving(null)}>
            ไม่ลบ
          </Button>
          <Button
            variant="danger"
            loading={remove.isPending}
            onClick={async () => {
              if (removing && (await run(remove.mutateAsync(removing.id)))) setRemoving(null)
            }}
          >
            ลบลิงก์
          </Button>
        </div>
      </Dialog>
    </Glass>
  )
}
