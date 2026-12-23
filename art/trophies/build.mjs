// node art/trophies/build.mjs: the built-in trophies' pictures, from the
// masters in art/trophies/masters (never changed) to small WebP files in
// art/trophies/out and to src/trophy_art.ts, which the plugin is built from.
// Needs ImageMagick (`magick`) with WebP.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const masters = join(here, 'masters');
const out = join(here, 'out');
mkdirSync(out, {recursive: true});

// The three cups share one square window of their masters (gold's laurels set
// its width), so they keep the size they have beside each other. 144 px: four
// times the 36 px they are drawn at in a 48 px icon, twice that with Steam's
// UI at 1.5x, and enough for Achievement Creation's enlarged preview.
const CUP = {crop: [1156, 1156, 48, 0], size: [144, 144]};
// The chalice's figure in its master: left, top, width, height.
const FIGURE = [251, 90, 748, 1107];
// It stands in its box where the chalice before it stood: 59 of the box's 64
// units tall, from 1.8 down, about the middle.
const BOX = 64;
const STANDS = {top: 1.8, height: 59};
const UNIT = STANDS.height / FIGURE[3]; // box units to a master pixel
const TROPHIES = {
  bronze: {file: 'Steam-Bronze-Smooth.webp', sha256: 'dfc7e4bd7b954f9009ebd09e86c681739572541e2acaa74730076e0257a9c859', ...CUP},
  silver: {file: 'Steam-Silver-Smooth.webp', sha256: '852caa838e96e177b30154ad050603aa442d72f9d851234134cd4932a0fb54d4', ...CUP},
  gold: {file: 'Steam-Laurel-Gold-v2.webp', sha256: '3b81e13adef350783151190d044b9c91112fcab2dec283bb5c15bfabb6839b8e', ...CUP},
  // The figure and a pixel of air, at 256 px tall. 128 is more than it is ever
  // drawn at (110 px at the largest frame of its flight, Steam's UI at 1.5x),
  // but scaled by so little its thin lines blurred; from 256 they stay crisp.
  platinum: {file: 'Steam-Platinum-v3.webp', sha256: '4c7b775f2a886546d2d77214ccc1e09c4d45ff5a1b10d788ad6db634d0649803', crop: [754, 1109, 248, 89], size: [174, 256]},
};

const unitX = (px) => BOX / 2 + (px - (FIGURE[0] + FIGURE[2] / 2)) * UNIT;
const unitY = (px) => STANDS.top + (px - FIGURE[1]) * UNIT;

const urls = {};
for (const [tier, {file, sha256, crop, size}] of Object.entries(TROPHIES)) {
  const master = join(masters, file);
  const found = createHash('sha256').update(readFileSync(master)).digest('hex');
  if (found !== sha256) throw new Error(`${file} is not the approved master (sha256 ${found})`);
  const target = join(out, `${tier}.webp`);
  // Scaled in linear light with a filter that does not ring (Lanczos left a
  // dark line inside the rims); the alpha is kept exact.
  execFileSync('magick', [
    master, '-crop', `${crop[0]}x${crop[1]}+${crop[2]}+${crop[3]}`, '+repage',
    '-colorspace', 'RGB', '-filter', 'RobidouxSharp', '-resize', `${size[0]}x${size[1]}!`, '-colorspace', 'sRGB',
    '-strip', '-quality', '90', '-define', 'webp:method=6', '-define', 'webp:alpha-quality=100', '-define', 'webp:use-sharp-yuv=true',
    target,
  ]);
  const data = readFileSync(target);
  urls[tier] = `data:image/webp;base64,${data.toString('base64')}`;
  console.log(`${tier}: ${size[0]}x${size[1]}, ${data.length} bytes`);
}

// The chalice's metal inside its dark line (18 master px), as an outline in
// box units: the celebration cuts the chalice's heat to it, as it did to the
// drawn chalice's.
const CELL = 3; // master px to a cell
const N = 1254 / CELL;
const mask = execFileSync('magick', [
  join(masters, TROPHIES.platinum.file), '-alpha', 'extract', '-threshold', '50%', '-morphology', 'Erode', 'Disk:18',
  '-filter', 'Box', '-resize', `${N}x${N}!`, '-depth', '8', 'gray:-',
], {maxBuffer: 1 << 26});
if (mask.length !== N * N) throw new Error(`mask is ${mask.length} bytes, not ${N * N}`);

// The closed lines along which the mask crosses one half (marching squares),
// each crossing placed where the values say it is; in master px.
function outlines() {
  const at = (i, j) => (i < 0 || j < 0 || i >= N || j >= N ? 0 : mask[j * N + i] / 255);
  const W = N + 2;
  // A crossing lies between a cell and its right (0) or lower (1) neighbour.
  const key = (i, j, down) => ((j + 1) * W + i + 1) * 2 + down;
  const point = (k) => {
    const [down, cell] = [k & 1, k >> 1];
    const [i, j] = [(cell % W) - 1, Math.floor(cell / W) - 1];
    const [a, b] = [at(i, j), down ? at(i, j + 1) : at(i + 1, j)];
    const t = (0.5 - a) / (b - a);
    return [(i + 0.5 + (down ? 0 : t)) * CELL, (j + 0.5 + (down ? t : 0)) * CELL];
  };
  const links = new Map();
  const join2 = (a, b) => {
    for (const [p, q] of [[a, b], [b, a]]) links.has(p) ? links.get(p).push(q) : links.set(p, [q]);
  };
  for (let j = -1; j < N; j++) {
    for (let i = -1; i < N; i++) {
      const [a, b, c, d] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
      const code = (a > 0.5) | ((b > 0.5) << 1) | ((c > 0.5) << 2) | ((d > 0.5) << 3);
      if (code === 0 || code === 15) continue;
      const [top, right, bottom, left] = [key(i, j, 0), key(i + 1, j, 1), key(i, j + 1, 0), key(i, j, 1)];
      const full = a + b + c + d > 2;
      const cuts = {
        1: [[left, top]], 2: [[top, right]], 3: [[left, right]], 4: [[right, bottom]],
        5: full ? [[top, right], [left, bottom]] : [[left, top], [right, bottom]],
        6: [[top, bottom]], 7: [[left, bottom]], 8: [[left, bottom]], 9: [[top, bottom]],
        10: full ? [[left, top], [right, bottom]] : [[top, right], [left, bottom]],
        11: [[right, bottom]], 12: [[left, right]], 13: [[top, right]], 14: [[left, top]],
      }[code];
      for (const [p, q] of cuts) join2(p, q);
    }
  }
  const loops = [];
  const seen = new Set();
  for (const start of links.keys()) {
    if (seen.has(start)) continue;
    const loop = [];
    let [prev, cur] = [-1, start];
    do {
      seen.add(cur);
      loop.push(point(cur));
      const [p, q] = links.get(cur);
      [prev, cur] = [cur, p === prev ? q : p];
    } while (cur !== start && !seen.has(cur));
    loops.push(loop);
  }
  return loops;
}

// Fewer points: drops every point nearer than `slack` to the line between its
// neighbours that stay.
function thin(loop, slack) {
  const from = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  const far = loop.reduce((best, p, i) => (from(p, loop[0]) > from(loop[best], loop[0]) ? i : best), 0);
  const keep = (pts) => {
    if (pts.length < 3) return pts.slice(0, -1);
    const [a, b] = [pts[0], pts[pts.length - 1]];
    const l = from(a, b) || 1e-9;
    let [worst, split] = [0, 0];
    for (let i = 1; i < pts.length - 1; i++) {
      const d = Math.abs((pts[i][0] - a[0]) * (b[1] - a[1]) - (pts[i][1] - a[1]) * (b[0] - a[0])) / l;
      if (d > worst) [worst, split] = [d, i];
    }
    return worst <= slack ? [a] : [...keep(pts.slice(0, split + 1)), ...keep(pts.slice(split))];
  };
  return [...keep(loop.slice(0, far + 1)), ...keep([...loop.slice(far), loop[0]])];
}

const area = (loop) => Math.abs(loop.reduce((sum, p, i) => sum + p[0] * loop[(i + 1) % loop.length][1] - loop[(i + 1) % loop.length][0] * p[1], 0)) / 2;
const loops = outlines().sort((a, b) => area(b) - area(a));
// One piece: a second one of any size would be a part of the chalice left out.
if (loops.length > 1 && area(loops[1]) > 200) throw new Error('the chalice is not one piece');
const tenth = (value) => Math.round(value * 10) / 10;
const outline = thin(loops[0], 0.07 / UNIT).map(([x, y]) => `${tenth(unitX(x))} ${tenth(unitY(y))}`);
const pathD = `M${outline.join('L')}Z`;
console.log(`outline: ${outline.length} points, ${pathD.length} chars`);

const [cw, ch, cx, cy] = TROPHIES.platinum.crop;
const percent = (units) => Math.round((units / BOX) * 10000) / 100;
const rect = [percent(unitX(cx)), percent(unitY(cy)), percent(cw * UNIT), percent(ch * UNIT)];

writeFileSync(
  join(here, '..', '..', 'src', 'trophy_art.ts'),
  `/**
 * @fileoverview The built-in trophies' pictures. Written by
 * \`node art/trophies/build.mjs\` from the masters in art/trophies/masters;
 * never edited by hand.
 */

import type {TrophyTier} from './settings';

/**
 * Each tier's trophy as a WebP data URL: the cups ${CUP.size[0]} px square, the
 * platinum chalice ${TROPHIES.platinum.size[0]}x${TROPHIES.platinum.size[1]}.
 */
export const TROPHY_ART: Record<TrophyTier, string> = {
${Object.entries(urls).map(([tier, url]) => `  ${tier}:\n    '${url}',`).join('\n')}
};

/**
 * Where the chalice's picture lies in its box, in percent of the box: left,
 * top, width and height.
 */
export const CHALICE_RECT: [number, number, number, number] = [
  ${rect.join(', ')},
];

/**
 * The chalice's metal inside its dark line, in the 64 units of its box: the
 * shape the celebration cuts its heat to.
 */
export const CHALICE_OUTLINE =
  '${pathD}';
`,
);
console.log(`chalice picture at ${rect.join(', ')} % of its box`);
