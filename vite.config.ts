import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';

const CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; " +
  "img-src 'self' data: blob: https://cdn.pixabay.com; media-src blob:; " +
  "connect-src 'self' data: blob: https://senses.dhurta.org https://cdn.pixabay.com https://raw.githubusercontent.com; object-src 'none'; base-uri 'self'";

/** Adds the CSP and writes a service worker that precaches the built files. Build only. */
function release(): Plugin {
  return {
    name: 'dhurta-release',
    apply: 'build',
    transformIndexHtml: () => [
      { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' },
    ],
    generateBundle(_o, bundle) {
      const files = ['./', 'index.html', 'theme.js', 'manifest.webmanifest', 'favicon.ico', 'logo.png',
        'icons/favicon-32.png', 'icons/apple-touch-icon.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-192.png', 'icons/maskable-512.png',
        ...Object.keys(bundle).filter((f) => f !== 'index.html')];
      const version = Date.now().toString(36);
      const sw = readFileSync('scripts/sw.template.js', 'utf8')
        .replace('__VERSION__', version)
        .replace('__FILES__', JSON.stringify([...new Set(files)]));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: sw });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), release()],
  server: { port: 5440, strictPort: true },
  preview: { port: 5441, strictPort: true },
  test: { include: ['tests/**/*.test.ts'] },
} as never);
