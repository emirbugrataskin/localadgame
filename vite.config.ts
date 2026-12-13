import { defineConfig } from 'vitest/config';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  // Relative paths so the build works from any folder (GitHub Pages serves it under /<repo>/).
  base: './',
  build: { target: 'es2022' },
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon-192.png', 'icon-512.png', 'apple-touch-icon.png'],
      workbox: { globPatterns: ['**/*.{js,css,html,png,webmanifest,woff2}'] },
      manifest: {
        name: 'Reklamsız',
        short_name: 'Reklamsız',
        description: 'Reklamdaki koşu-ateş oyunu. Reklamsız, internetsiz, cihazında.',
        lang: 'tr',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#10141c',
        theme_color: '#10141c',
        start_url: './',
        scope: './',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
});
