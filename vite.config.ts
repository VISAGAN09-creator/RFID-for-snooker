import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { fileURLToPath, URL } from 'node:url';
import { BRAND } from './src/lib/brand';

const manifest = JSON.stringify({
  name: BRAND.fullName,
  short_name: BRAND.shortName,
  description: BRAND.description,
  start_url: '/',
  scope: '/',
  display: 'standalone',
  background_color: BRAND.backgroundColor,
  theme_color: BRAND.themeColor,
  icons: [{ src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' }],
});

const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">
  <rect width="96" height="96" rx="24" fill="${BRAND.themeColor}"/>
  <text x="48" y="60" text-anchor="middle" fill="${BRAND.iconForeground}" font-family="Georgia,serif" font-size="35" font-weight="700">${BRAND.mark}</text>
</svg>`;

function brandAssets(): Plugin {
  return {
    name: 'brand-assets',
    transformIndexHtml(html) {
      return html
        .replaceAll('__BRAND_FULL_NAME__', BRAND.fullName)
        .replaceAll('__BRAND_SHORT_NAME__', BRAND.shortName)
        .replaceAll('__BRAND_DESCRIPTION__', BRAND.description)
        .replaceAll('__BRAND_THEME_COLOR__', BRAND.themeColor);
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const path = request.url?.split('?')[0];
        if (path === '/manifest.webmanifest') {
          response.setHeader('Content-Type', 'application/manifest+json');
          response.end(manifest);
          return;
        }
        if (path === '/favicon.svg') {
          response.setHeader('Content-Type', 'image/svg+xml');
          response.end(favicon);
          return;
        }
        next();
      });
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'manifest.webmanifest', source: manifest });
      this.emitFile({ type: 'asset', fileName: 'favicon.svg', source: favicon });
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), brandAssets()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  optimizeDeps: {
    exclude: ['lucide-react'],
  },
});
