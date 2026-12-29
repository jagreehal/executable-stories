// Draws Spec and the icon as the SVGs beside this file: node drawings/draw.mjs
import { copyFileSync, writeFileSync } from 'node:fs';
import { URL } from 'node:url';

const INK = '#14241f',
  PAPER = '#fffdf5',
  MINT = '#34d399',
  PALE = '#c9efdf',
  BLUE = '#5b9dfa',
  GOLD = '#fbbf24',
  RED = '#f0545c',
  IDLE = '#d5dcd8';
const L = (w, c = INK) =>
  `stroke="${c}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
// Hinged at its lower tip, where it tucks into the pad.
const bolt = (x, y, k, r, f = GOLD, w = 7) =>
  `<path transform="translate(${x} ${y}) rotate(${r}) scale(${k}) translate(8 -32)" d="M5 -32 L-19 7 H-3 L-8 32 L19 -9 H4 L14 -32 Z" fill="${f}" ${L(w / k)}/>`;
const limb = (d, x, y) =>
  `<path d="${d}" fill="none" ${L(9)}/><circle cx="${x}" cy="${y}" r="11" fill="${MINT}" ${L(7)}/>`;
const legs = `<path d="M124 274 v22 M178 274 v22" ${L(9)}/><path d="M100 312 q0 -18 20 -18 h12 v18 z M170 312 v-18 h12 q20 0 20 18 z" fill="${MINT}" ${L(7)}/>`;
const rect = (x, y, w, h, f) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="${f}" ${L(7)}/>`;
const ring = (x, y, w = 8, r = 6, h = 24) =>
  `<circle cx="${x}" cy="${y + 15}" r="${r}" fill="${INK}"/><path d="M${x} ${y + 14} v-${h}" fill="none" ${L(w)}/>`;
const rows = (c, fill = [1, 1, 1]) =>
  [118, 84, 104]
    .map((w, i) => {
      const y = 192 + i * 23;
      return `<rect x="88" y="${y}" width="15" height="15" rx="2" fill="${fill[i] ? c[i] : IDLE}"/><rect x="111" y="${y + 2.5}" width="${w - 21}" height="10" rx="2" fill="${IDLE}"/>${fill[i] ? `<rect x="111" y="${y + 2.5}" width="${(w - 21) * fill[i]}" height="10" rx="2" fill="${c[i]}"/>` : ''}`;
    })
    .join('');
const eyes = (dx = 0, dy = 0, o = 1) =>
  [-29, 29]
    .map(
      (x) =>
        `<ellipse cx="${149 + x + dx}" cy="${142 + dy}" rx="11.5" ry="${17 * o}" fill="${INK}"/><circle cx="${153 + x + dx * 1.6}" cy="${135 + dy * 1.5}" r="4.4" fill="#fff"/>`,
    )
    .join('');
const line = (d, w = 6) => `<path d="${d}" fill="none" ${L(w)}/>`;
const C = [BLUE, GOLD, MINT],
  down = limb('M66 192 Q36 202 36 226', 36, 231);
const make = (b, arms, face, r, front = '') =>
  arms +
  legs +
  b +
  rect(82, 84, 162, 194, PALE) +
  rect(68, 74, 162, 196, PAPER) +
  [86, 111, 136, 162, 187, 212].map((x) => ring(x, 74)).join('') +
  face +
  r +
  front;
const TICK = 'M-26 2 L-8 20 L28 -22',
  CROSS = 'M-20 -20 L20 20 M20 -20 L-20 20';
const mark = (d, c) =>
  `<g transform="translate(214 28) scale(1.25)"><path d="${d}" fill="none" ${L(30)}/><path d="${d}" fill="none" ${L(16, c)}/></g>`;
const V = {
  ready: make(
    bolt(194, 88, 1.45, 14),
    down + limb('M234 192 Q268 180 268 148', 268, 142),
    eyes() + line('M139 164 Q149 175 159 164'),
    rows(C, [0, 0, 0]),
  ),
  running: make(
    bolt(194, 88, 1.45, 22),
    down + limb('M234 196 Q262 196 280 184', 285, 181),
    eyes(7, 3, 0.86) + line('M150 168 h12'),
    rows(C, [1, 0.6, 0]),
  ),
  passed: make(
    mark(TICK, MINT),
    limb('M66 172 Q38 152 36 114', 36, 109) +
      limb('M234 172 Q266 152 268 114', 268, 109),
    line('M108 146 q12 -17 24 0 M166 146 q12 -17 24 0', 7) +
      line('M134 162 Q149 182 164 162'),
    rows(C),
  ),
  failed: make(
    mark(CROSS, RED),
    down + limb('M234 206 Q262 208 280 194', 285, 190),
    eyes(3, 5) + line('M144 174 h12') + line('M108 117 h23 M168 108 l24 5'),
    rows([BLUE, GOLD, RED]),
  ),
};
// Redrawn for tiny sizes: three rings, no mouth, no limbs, heavier line.
const icons = {
  icon: `<rect x="8" y="13" width="48" height="48" rx="3" fill="${PAPER}" ${L(5)}/>${[19, 32, 45].map((x) => `<path d="M${x} 5 v13" ${L(5)}/>`).join('')}<path d="M36 23 L20 42 H29 L25 56 L44 35 H35 L40 23 Z" fill="${GOLD}" ${L(3.5)}/>`,
};
// A light edge, like a sticker, so the ink outline survives on dark backgrounds.
const sticker = (b, w) =>
  `<filter id="s" x="-15%" y="-15%" width="130%" height="130%"><feMorphology in="SourceAlpha" operator="dilate" radius="${w}" result="m"/><feFlood flood-color="#fff"/><feComposite in2="m" operator="in"/><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter><g filter="url(#s)">${b}</g>`;
const VB = '0 -34 324 358';
const save = (n, vb, b) =>
  writeFileSync(
    new URL(`${n}.svg`, import.meta.url),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}">${b}</svg>\n`,
  );
for (const [n, b] of Object.entries(V)) {
  save(n, VB, b);
  save(`${n}-on-dark`, VB, sticker(b, 6));
}
for (const [n, b] of Object.entries(icons)) {
  save(n, '0 0 64 64', b);
  save(`${n}-on-dark`, '-3 -3 70 70', sticker(b, 2));
}
// The docs site shows these four. The white edge disappears on a light page, so one file does both themes.
for (const [from, to] of [
  ['icon', 'favicon'],
  ['ready', 'spec/ready'],
  ['passed', 'spec/passed'],
  ['failed', 'spec/failed'],
]) {
  copyFileSync(
    new URL(`${from}-on-dark.svg`, import.meta.url),
    new URL(`../public/${to}.svg`, import.meta.url),
  );
}
