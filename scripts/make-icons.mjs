// สร้าง PNG ไอคอน placeholder (เหรียญสี #E9A23B + เครื่องหมายถูก บนพื้น #EBE9EE) โดยไม่พึ่งไลบรารี
// ใช้: node scripts/make-icons.mjs
import { deflateSync } from 'node:zlib'
import { writeFileSync } from 'node:fs'

function crc32(buf) {
  let c, crc = 0xffffffff
  for (const b of buf) { c = (crc ^ b) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c }
  return (crc ^ 0xffffffff) >>> 0
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type), data])
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td))
  return Buffer.concat([len, td, crc])
}
// ระยะจากจุดถึงเส้นตรง (สำหรับวาดเครื่องหมายถูก)
function distSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
}
function png(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size)
  const c = size / 2, r = size * 0.36, w = size * 0.045
  // จุดของเครื่องหมายถูก (สัดส่วนจากโลโก้ 30x30: M9 16.5 l4 4 l8-9)
  const k = (v) => (v / 30) * size
  const p1 = [k(9.5), k(16.2)], p2 = [k(13.2), k(20)], p3 = [k(21), k(11.2)]
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0
    for (let x = 0; x < size; x++) {
      const o = y * (size * 4 + 1) + 1 + x * 4
      let col = [0xeb, 0xe9, 0xee]
      const d = Math.hypot(x - c, y - c)
      if (d <= r) col = d > r - w * 0.7 ? [0xc7, 0x83, 0x2a] : [0xe9, 0xa2, 0x3b]
      const tick = Math.min(distSeg(x, y, ...p1, ...p2), distSeg(x, y, ...p2, ...p3))
      if (tick <= w * 0.9 && d <= r) col = [0x13, 0x30, 0x3a]
      raw[o] = col[0]; raw[o + 1] = col[1]; raw[o + 2] = col[2]; raw[o + 3] = 255
    }
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}
writeFileSync('public/icon-192.png', png(192))
writeFileSync('public/icon-512.png', png(512))
console.log('icons written')
