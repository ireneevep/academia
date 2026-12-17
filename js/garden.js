/* Academia · jardín. Cada examen tiene su planta: crece con el trabajo hecho y se mustia si
   pasas días sin estudiar esa asignatura. Dibujo vectorial generado aquí, sin imágenes. */
import { hashStr } from './coach.js';

export const SPECIES = [
  { k: 'girasol', name: 'Girasol' },
  { k: 'cactus', name: 'Cactus' },
  { k: 'arbol', name: 'Árbol' },
  { k: 'tulipan', name: 'Tulipán' },
  { k: 'helecho', name: 'Helecho' },
  { k: 'lavanda', name: 'Lavanda' }
];
export const STAGES = ['Semilla', 'Brote', 'Plantita', 'Creciendo', 'Casi lista', 'En flor'];

/** La especie sale del id del examen: siempre la misma para ese examen. */
export function speciesOf(examId) { return SPECIES[hashStr('p' + examId) % SPECIES.length]; }

/** Etapa (0–5) según la fracción de trabajo hecho. */
export function stageOf(frac) {
  if (frac >= 0.85) return 5;
  if (frac >= 0.6) return 4;
  if (frac >= 0.4) return 3;
  if (frac >= 0.2) return 2;
  if (frac >= 0.03) return 1;
  return 0;
}

/** Sed: días desde la última sesión de esa asignatura. */
export function thirstOf(daysSince) {
  if (daysSince == null) return 'seed';
  if (daysSince >= 4) return 'wilted';
  if (daysSince >= 2) return 'thirsty';
  return 'fresh';
}

const leaf = (x, y, ang, L, W, col) => `<ellipse cx="${x + Math.cos(ang) * L / 2}" cy="${y + Math.sin(ang) * L / 2}" rx="${L / 2}" ry="${W / 2}" transform="rotate(${ang * 180 / Math.PI} ${x + Math.cos(ang) * L / 2} ${y + Math.sin(ang) * L / 2})" fill="${col}"/>`;

/** SVG de la planta. opts: { species, stage, state ('fresh'|'thirsty'|'wilted'|'seed'), pot (color), size } */
export function plantSVG({ species = 'girasol', stage = 0, state = 'fresh', pot = '#e8ad14', size = 120, label = '' } = {}) {
  const wil = state === 'wilted';
  const G = wil ? '#a7a05e' : state === 'thirsty' ? '#6fae4c' : '#4f9e3f';
  const G2 = wil ? '#bcb27a' : '#7cc35d';
  const base = 118; // superficie de la tierra
  let p = '';
  const st = stage;
  if (st === 0) {
    p = `<ellipse cx="60" cy="${base - 9}" rx="6.5" ry="4.5" fill="#9a6a35"/><path d="M60 ${base - 13} q2 -7 7 -8" stroke="${G}" stroke-width="2.5" fill="none" stroke-linecap="round"/>`;
  } else if (species === 'girasol') {
    const h = [0, 18, 36, 54, 70, 84][st];
    p += `<path d="M60 ${base} C 58 ${base - h * 0.5} 62 ${base - h * 0.7} 60 ${base - h}" stroke="${G}" stroke-width="4" fill="none" stroke-linecap="round"/>`;
    for (let i = 0; i < Math.min(st, 4); i++) { const y = base - 10 - i * (h / 5); p += leaf(60, y, -Math.PI * (i % 2 ? 0.15 : 0.85), 16 + st * 2, 9, i % 2 ? G : G2); }
    if (st >= 4) {
      const r = st === 5 ? 15 : 8, cy = base - h;
      const petals = st === 5 ? 14 : 8;
      for (let i = 0; i < petals; i++) { const a = i / petals * Math.PI * 2; p += leaf(60, cy, a, r + 9, 8, wil ? '#d8c27a' : '#f6c235'); }
      p += `<circle cx="60" cy="${cy}" r="${r * 0.65}" fill="${wil ? '#8a6a3a' : '#7a4a1e'}"/>`;
      if (st === 5) for (let i = 0; i < 6; i++) p += `<circle cx="${60 + Math.cos(i) * 4}" cy="${cy + Math.sin(i * 2) * 4}" r="1.2" fill="#c99a45"/>`;
    }
  } else if (species === 'cactus') {
    const h = [0, 16, 30, 44, 56, 64][st], w = [0, 12, 16, 20, 22, 24][st];
    const col = wil ? '#9fa16a' : '#5aa86a';
    p += `<rect x="${60 - w / 2}" y="${base - h}" width="${w}" height="${h + 2}" rx="${w / 2}" fill="${col}"/>`;
    p += `<path d="M60 ${base - h + 6} V ${base - 4}" stroke="#3f8a52" stroke-width="1.5" opacity=".5"/>`;
    if (st >= 3) {
      const ah = st >= 4 ? 22 : 14;
      p += `<path d="M${60 - w / 2} ${base - h * 0.45} h-8 a5 5 0 0 1 -5 -5 v-${ah}" stroke="${col}" stroke-width="9" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
      if (st >= 4) p += `<path d="M${60 + w / 2} ${base - h * 0.6} h7 a5 5 0 0 0 5 -5 v-${ah - 6}" stroke="${col}" stroke-width="9" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
    }
    for (let i = 0; i < st * 3; i++) p += `<circle cx="${60 - w / 2 + 3 + (i * 7) % (w - 4)}" cy="${base - 6 - (i * 11) % Math.max(8, h - 8)}" r=".9" fill="#2f6a3d"/>`;
    if (st === 5) for (let i = 0; i < 6; i++) p += leaf(60, base - h - 2, -Math.PI / 2 + (i - 2.5) * 0.45, 12, 6, wil ? '#d4a3a8' : '#f07aa0');
  } else if (species === 'arbol') {
    const h = [0, 18, 32, 46, 56, 62][st];
    p += `<path d="M60 ${base} V ${base - h}" stroke="${wil ? '#8a6a48' : '#7a5232'}" stroke-width="${2 + st * 1.3}" stroke-linecap="round"/>`;
    if (st >= 3) p += `<path d="M60 ${base - h * 0.55} l-12 -10 M60 ${base - h * 0.7} l11 -9" stroke="#7a5232" stroke-width="${st}" stroke-linecap="round"/>`;
    const R = [0, 7, 14, 20, 25, 29][st];
    const cy = base - h - R * 0.4;
    const crown = [[0, 0, 1], [-0.6, 0.3, 0.75], [0.6, 0.3, 0.75], [-0.3, -0.45, 0.7], [0.35, -0.4, 0.7]].slice(0, st >= 3 ? 5 : st >= 2 ? 3 : 1);
    for (const [dx, dy, k] of crown) p += `<circle cx="${60 + dx * R}" cy="${cy + dy * R}" r="${R * k}" fill="${wil ? '#a9a36a' : dx ? G2 : G}"/>`;
    if (st === 5) for (let i = 0; i < 7; i++) p += `<circle cx="${60 + Math.cos(i * 2.3) * R * 0.8}" cy="${cy + Math.sin(i * 1.7) * R * 0.6}" r="3" fill="${wil ? '#b98a70' : '#e4553f'}"/>`;
  } else if (species === 'tulipan') {
    const h = [0, 14, 30, 46, 58, 66][st];
    p += `<path d="M60 ${base} V ${base - h}" stroke="${G}" stroke-width="3.5" stroke-linecap="round"/>`;
    if (st >= 1) p += `<path d="M60 ${base} C 44 ${base - 14} 42 ${base - 24 - st * 4} 46 ${base - 30 - st * 6} C 52 ${base - 18} 56 ${base - 10} 60 ${base}" fill="${G2}"/>`;
    if (st >= 2) p += `<path d="M60 ${base} C 76 ${base - 12} 78 ${base - 20 - st * 3} 74 ${base - 24 - st * 5} C 68 ${base - 14} 64 ${base - 8} 60 ${base}" fill="${G}"/>`;
    if (st >= 4) {
      const cy = base - h, col = wil ? '#d7a0a0' : ['#e8505b', '#f07aa0', '#9b7ff0'][hashStr(species + pot) % 3];
      p += st === 5
        ? `<path d="M48 ${cy - 4} C 48 ${cy + 10} 72 ${cy + 10} 72 ${cy - 4} L 68 ${cy - 16} L 64 ${cy - 6} L 60 ${cy - 18} L 56 ${cy - 6} L 52 ${cy - 16} Z" fill="${col}"/>`
        : `<ellipse cx="60" cy="${cy - 5}" rx="7" ry="10" fill="${col}"/>`;
    }
  } else if (species === 'helecho') {
    const n = [0, 2, 3, 5, 6, 7][st], L = [0, 18, 28, 38, 46, 52][st];
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (i - (n - 1) / 2) * 0.38;
      const x2 = 60 + Math.cos(a) * L, y2 = base + Math.sin(a) * L;
      const cx = 60 + Math.cos(a - 0.3) * L * 0.6, cy = base + Math.sin(a - 0.3) * L * 0.6;
      p += `<path d="M60 ${base} Q ${cx} ${cy} ${x2} ${y2}" stroke="${G}" stroke-width="2" fill="none"/>`;
      for (let j = 1; j < 6; j++) {
        const t = j / 6, x = (1 - t) * (1 - t) * 60 + 2 * (1 - t) * t * cx + t * t * x2, y = (1 - t) * (1 - t) * base + 2 * (1 - t) * t * cy + t * t * y2;
        p += leaf(x, y, a - Math.PI / 2, 9 - j, 4, j % 2 ? G2 : G) + leaf(x, y, a + Math.PI / 2, 9 - j, 4, j % 2 ? G : G2);
      }
      if (st === 5 && i === Math.floor(n / 2)) p += `<circle cx="${x2}" cy="${y2 - 3}" r="3.5" fill="none" stroke="${G}" stroke-width="2"/>`;
    }
  } else { // lavanda
    const n = [0, 1, 3, 4, 5, 7][st], h = [0, 22, 36, 48, 56, 62][st];
    for (let i = 0; i < n; i++) {
      const dx = (i - (n - 1) / 2) * 7, hh = h - Math.abs(dx) * 0.6;
      p += `<path d="M60 ${base} Q ${60 + dx * 0.4} ${base - hh / 2} ${60 + dx} ${base - hh}" stroke="${G}" stroke-width="2" fill="none"/>`;
      if (st >= 3) for (let j = 0; j < (st >= 4 ? 5 : 3); j++) p += `<ellipse cx="${60 + dx + (j % 2 ? 1.5 : -1.5)}" cy="${base - hh + j * 4}" rx="2.6" ry="3.4" fill="${wil ? '#b4a6c4' : st === 5 ? '#8a63d2' : '#a88be0'}"/>`;
    }
    p += leaf(60, base - 2, -Math.PI * 0.8, 14, 4, G2) + leaf(60, base - 2, -Math.PI * 0.2, 14, 4, G2);
  }
  const droop = wil && st > 0 ? ` transform="rotate(9 60 ${base}) translate(0 3)"` : '';
  const drops = state === 'thirsty' ? '<path d="M98 30 q4 6 0 9 q-4 -3 0 -9z" fill="#8fc7ec" opacity=".8"/>' : '';
  return `<svg class="plant" viewBox="0 0 120 150" width="${size}" height="${size * 1.25}" role="img" aria-label="${label}">
    <g${droop}>${p}</g>${drops}
    <path d="M30 118 h60 l-7 30 h-46 z" fill="${pot}"/><rect x="26" y="112" width="68" height="10" rx="4" fill="${pot}"/><rect x="26" y="112" width="68" height="10" rx="4" fill="#000" opacity=".08"/>
    <ellipse cx="60" cy="116" rx="30" ry="3" fill="#6b4524" opacity=".55"/>
  </svg>`;
}
