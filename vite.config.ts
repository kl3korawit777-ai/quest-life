import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// GitHub Pages: https://<user>.github.io/quest-life/  → base ต้องตรงกับชื่อ repo
const base = '/quest-life/'

export default defineConfig({
  base,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Quest Life',
        short_name: 'Quest',
        description: 'งาน เควส ปฏิทิน และ Coins แลกรางวัล',
        lang: 'th',
        start_url: base,
        scope: base,
        display: 'standalone',
        background_color: '#EBE9EE',
        theme_color: '#24726D',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // ข้อมูลทั้งหมดอยู่ที่ Supabase: ไม่ cache การเรียก API ให้ผู้ใช้เห็นข้อมูลเก่า
        navigateFallback: null,
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
      },
    }),
  ],
  test: { environment: 'node' },
})
