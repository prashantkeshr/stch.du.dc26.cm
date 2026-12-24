/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import html from '../index.html?raw';
import manifestText from '../public/manifest.webmanifest?raw';
import config from '../vite.config.ts?raw';

const files = import.meta.glob('../public/**/*.{png,ico,jpg}', { query: '?inline', import: 'default', eager: true }) as Record<string, string>;
const has = (p: string) => `../public/${p}` in files;
/** Width and height are the two numbers at the start of a PNG. */
const pngSize = (p: string) => {
  const b = atob(files[`../public/${p}`].split(',')[1]);
  const at = (i: number) => [0, 1, 2, 3].reduce((n, k) => n * 256 + b.charCodeAt(i + k), 0);
  return `${at(16)}x${at(20)}`;
};

describe('brand files', () => {
  const manifest = JSON.parse(manifestText) as { icons: { src: string; sizes: string; purpose: string }[] };
  const icons = manifest.icons.map((i) => ({ ...i, src: i.src.replace('./', '') }));
  it('points every icon link at a file that exists', () => {
    const links = [...html.matchAll(/<link rel="(?:icon|apple-touch-icon)"[^>]*href="\.\/([^"]+)"/g)].map((m) => m[1]);
    expect(links).toEqual(['favicon.ico', 'icons/favicon-32.png', 'icons/apple-touch-icon.png']);
    for (const f of links) expect(has(f), f).toBe(true);
  });
  it('offers install icons at the sizes they claim, plain and maskable', () => {
    for (const i of icons) expect(pngSize(i.src), i.src).toBe(i.sizes);
    expect(icons.map((i) => `${i.sizes} ${i.purpose}`).sort()).toEqual(['192x192 any', '192x192 maskable', '512x512 any', '512x512 maskable']);
  });
  it('has a share preview and keeps the icons offline', () => {
    expect(html).toContain('property="og:image" content="https://sketch.dhurta.com/og.jpg"');
    expect(has('og.jpg')).toBe(true);
    for (const f of ['favicon.ico', 'logo.png', ...icons.map((i) => i.src)]) expect(config, f).toContain(`'${f}'`);
  });
});
