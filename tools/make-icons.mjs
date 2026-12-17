// Genera iconos y pantallas de carga a partir de un SVG. Uso: node tools/make-icons.mjs
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const mark = (full = true) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6d6df2"/><stop offset="1" stop-color="#3f2fb8"/></linearGradient>
    <linearGradient id="p" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#e6e4ff"/></linearGradient>
  </defs>
  ${full ? '<rect width="1024" height="1024" fill="url(#g)"/>' : ''}
  <g transform="translate(512 540)">
    <!-- libro abierto -->
    <path d="M-330 -170 C-230 -215 -110 -215 -12 -160 L-12 230 C-110 175 -230 175 -330 220 Z" fill="url(#p)"/>
    <path d="M330 -170 C230 -215 110 -215 12 -160 L12 230 C110 175 230 175 330 220 Z" fill="url(#p)"/>
    <!-- líneas de texto -->
    <g stroke="#5b5bd6" stroke-width="22" stroke-linecap="round" fill="none" opacity=".55">
      <path d="M-260 -95 C-200 -118 -130 -118 -75 -92"/><path d="M-260 -25 C-200 -48 -130 -48 -75 -22"/><path d="M-260 45 C-200 22 -130 22 -75 48"/>
    </g>
    <!-- barras de la agenda en la página derecha -->
    <g fill="#5b5bd6"><rect x="80" y="30" width="44" height="120" rx="14" opacity=".55"/><rect x="146" y="-30" width="44" height="180" rx="14" opacity=".8"/><rect x="212" y="-80" width="44" height="230" rx="14"/></g>
    <!-- marca de verificación -->
    <circle cx="0" cy="-300" r="92" fill="#ffd166"/>
    <path d="M-42 -302 L-10 -268 L46 -334" fill="none" stroke="#3f2fb8" stroke-width="30" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
</svg>`;

const browser = await chromium.launch();
const page = await browser.newPage();
async function shot(html, w, h, out) {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<html><body style="margin:0;width:${w}px;height:${h}px;overflow:hidden">${html}</body></html>`);
  await page.screenshot({ path: path.join(root, out), omitBackground: false });
}
const icon = s => `<div style="width:${s}px;height:${s}px">${mark().replace('<svg ', `<svg width="${s}" height="${s}" `)}</div>`;
for (const [s, n] of [[180, 'apple-touch-icon'], [192, 'icon-192'], [512, 'icon-512'], [64, 'favicon-64']]) await shot(icon(s), s, s, `icons/${n}.png`);
// maskable: margen de seguridad
await shot(`<div style="width:512px;height:512px;background:linear-gradient(135deg,#6d6df2,#3f2fb8);display:grid;place-items:center">${mark(false).replace('<svg ', '<svg width="380" height="380" ')}</div>`, 512, 512, 'icons/icon-maskable-512.png');
// pantallas de carga
const sizes = [[1320, 2868], [1290, 2796], [1260, 2736], [1206, 2622], [1179, 2556], [1284, 2778], [1170, 2532], [1242, 2688], [828, 1792], [1125, 2436], [1242, 2208], [750, 1334]];
for (const [w, h] of sizes) for (const mode of ['light', 'dark']) {
  const bg = mode === 'light' ? '#f4f4f9' : '#101017', ink = mode === 'light' ? '#1b1b2b' : '#efeff7';
  const s = Math.round(w * 0.26);
  await shot(`<div style="width:${w}px;height:${h}px;background:${bg};display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${Math.round(s * 0.18)}px;font-family:-apple-system,system-ui,sans-serif">
    <div style="width:${s}px;height:${s}px;border-radius:${Math.round(s * 0.225)}px;overflow:hidden;box-shadow:0 ${s * 0.08}px ${s * 0.25}px rgba(63,47,184,.35)">${mark().replace('<svg ', `<svg width="${s}" height="${s}" `)}</div>
    <div style="font-size:${Math.round(w * 0.075)}px;font-weight:800;color:${ink};letter-spacing:-.01em">Academia</div></div>`, w, h, `splash/${w}x${h}-${mode}.png`);
}
await browser.close();
console.log('ok');
