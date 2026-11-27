/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  // Relative base so the build works on any static host path (e.g. GitHub Pages /nihongo-drill/).
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon-180x180.png'],
      manifest: {
        name: 'Nihongo Drill — Belajar Bahasa Jepang',
        short_name: 'Nihongo Drill',
        description: 'Drill harian kana, kosakata, dan kanji sampai setara JLPT N3.',
        lang: 'id',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#fafaf9',
        theme_color: '#c9402a',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // The tokenizer + dictionary (~35 MB) are only needed for songs: cache them on first use instead of at install.
        globIgnores: ['kuromoji/**', 'dict/**'],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.includes('/kuromoji/') || url.pathname.includes('/dict/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'japanese-dictionaries',
              expiration: { maxEntries: 30 },
              cacheableResponse: { statuses: [200] },
            },
          },
        ],
      },
    }),
  ],
  test: {
    environment: 'node',
    setupFiles: ['./src/test/setup.ts'],
  },
})
