import { readFileSync } from 'node:fs';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { normalizeAppTarget, TARGET_META } from './src/config/appTarget.js';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd());
  const appTarget = normalizeAppTarget(process.env.VITE_APP_TARGET || env.VITE_APP_TARGET || 'all');
  const { title, themeColor } = TARGET_META[appTarget];

  return {
    define: { 'import.meta.env.VITE_APP_TARGET': JSON.stringify(appTarget) },
    publicDir: appTarget === 'customer' ? false : undefined,
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'evo-target-html',
        generateBundle() {
          if (appTarget === 'customer') {
            this.emitFile({
              type: 'asset',
              fileName: '_redirects',
              source: readFileSync(new URL('./public/_redirects', import.meta.url)),
            });
          }
        },
        transformIndexHtml(html) {
          return {
            html: html
              .replace(/<title>.*?<\/title>/, `<title>${title}</title>`)
              .replace(/<meta name="theme-color" content="[^"]*"\s*\/>/, `<meta name="theme-color" content="${themeColor}" />`),
            tags: appTarget === 'shipper' ? [
              { tag: 'link', attrs: { rel: 'manifest', href: '/shipper-manifest.webmanifest' } },
              { tag: 'meta', attrs: { name: 'apple-mobile-web-app-capable', content: 'yes' } },
              { tag: 'meta', attrs: { name: 'apple-mobile-web-app-title', content: 'EVO Shipper' } },
              { tag: 'meta', attrs: { name: 'apple-mobile-web-app-status-bar-style', content: 'default' } },
              { tag: 'link', attrs: { rel: 'apple-touch-icon', href: '/icons/shipper-192.png' } },
            ].map((tag) => ({ ...tag, injectTo: 'head' })) : [],
          };
        },
      },
    ],
    build: {
      outDir: process.env.VITE_OUT_DIR || (appTarget === 'all' ? 'dist' : `dist/${appTarget}`),
    },
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: 'http://127.0.0.1:5000',
          changeOrigin: true,
        },
      },
    },
  };
});
