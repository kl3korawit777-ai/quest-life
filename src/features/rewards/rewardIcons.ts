/** ไอคอนรางวัล (icon_key → [ชื่อ, path]) จาก Rewards.dc.html */
export const REWARD_ICONS: Record<string, readonly [string, string]> = {
  cup: ['แก้วเครื่องดื่ม', 'M6 8h12l-1.5 12h-9zM5 8h14M12 8V4l3-1'],
  play: ['ดูวิดีโอ', 'M4 5h16v12H4zM10 9l5 2-5 2zM8 21h8'],
  game: ['เกม', 'M6 9h12a4 4 0 0 1 0 8c-2 0-3-2-6-2s-4 2-6 2a4 4 0 0 1 0-8zM8 11v4M6 13h4M16 12h.01M18 14h.01'],
  moon: ['พักผ่อน', 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z'],
  bag: ['ซื้อของ', 'M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2'],
  food: ['ของกิน', 'M12 3L3 20h18zM9 14h.01M14 16h.01M12 10h.01'],
}
export const DEFAULT_ICON = 'cup'
export const iconPath = (key: string) => (REWARD_ICONS[key] ?? REWARD_ICONS[DEFAULT_ICON])[1]
