// Light maps for the three cups: pictures that are transparent except where
// they add light or shade to a cup, drawn over it by the toast at the Trophy
// Glow levels that use them. They are made from the cups' own derivatives
// (out/*.webp), so every highlight sits on a form the artwork already has, and
// the cups themselves are never repainted.
//
//   node art/trophies/light.mjs            writes out/<tier>_<map>.webp and src/cup_light_art.ts
//   node art/trophies/light.mjs --css DIR  also writes DIR/<tier>_<map>.txt (data URLs, for studies)
//
// metal: the cup's own lights and darks pushed apart at the scale of one drawn
//        pixel (36 px cup), a near-white lip beside a dark reflection.
// rim:   a keyline of light just outside the silhouette where it faces left,
//        the side the cup is lit from, and a soft shade on the other.
import {execFileSync} from 'node:child_process';
import {mkdirSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, 'out');
const N = 144;
// The maps reach PAD px past the cup's box on every side, so the keyline of a
// handle that touches the box's edge is not cut.
const PAD = 8;
const M = N + 2 * PAD;
// Where the light comes from: up and to the left, as the cups are painted.
const LIGHT = [-0.6, -0.8];

const TIERS = {
  silver: {hi: [255, 255, 255], lo: [16, 18, 22], deepest: 0.6, clarity: 1.5, lip: 0.6, under: 0.5, mouth: 0.3, rim: 0.6, shade: 0.5},
  bronze: {hi: [255, 219, 190], lo: [46, 16, 4], deepest: 0.7, clarity: 1.1, lip: 0.45, under: 0.4, mouth: 0.15, rim: 0.45, shade: 0.45},
  gold: {hi: [255, 244, 208], lo: [92, 44, 0], deepest: 0.75, clarity: 1.0, lip: 0.5, under: 0.45, mouth: 0.2, rim: 0.35, shade: 0.4},
};

function blur(src, size, sigma) {
  const radius = Math.ceil(sigma * 3);
  const kernel = [];
  for (let i = -radius; i <= radius; i++) kernel.push(Math.exp(-(i * i) / (2 * sigma * sigma)));
  const total = kernel.reduce((a, b) => a + b, 0);
  const pass = (from, dx, dy) => {
    const to = new Float64Array(size * size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        let sum = 0;
        for (let i = -radius; i <= radius; i++) {
          const xx = Math.min(size - 1, Math.max(0, x + i * dx));
          const yy = Math.min(size - 1, Math.max(0, y + i * dy));
          sum += from[yy * size + xx] * kernel[i + radius];
        }
        to[y * size + x] = sum / total;
      }
    }
    return to;
  };
  return pass(pass(src, 1, 0), 0, 1);
}

const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const bell = (v, centre, sigma) => Math.exp(-((v - centre) ** 2) / (2 * sigma * sigma));
const smooth = (edge0, edge1, v) => {
  const t = clamp((v - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
};

function build(tier) {
  const p = TIERS[tier];
  const raw = execFileSync('magick', [join(OUT, `${tier}.webp`), '-depth', '8', 'rgba:-'], {maxBuffer: 1 << 24});
  // The cup on a padded canvas: luminance (premultiplied) and alpha.
  const lum = new Float64Array(M * M);
  const alpha = new Float64Array(M * M);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const i = (y * N + x) * 4;
      const a = raw[i + 3] / 255;
      const at = (y + PAD) * M + x + PAD;
      alpha[at] = a;
      lum[at] = ((0.2126 * raw[i] + 0.7152 * raw[i + 1] + 0.0722 * raw[i + 2]) / 255) * a;
    }
  }
  const L = (i) => (alpha[i] > 0.01 ? lum[i] / alpha[i] : 0);
  // Local mean of the metal alone (the blur of premultiplied light over the
  // blur of alpha), at about one and a half drawn pixels.
  const wide = blur(lum, M, 6);
  const wideAlpha = blur(alpha, M, 6);
  // The lip's front edge: in each column, the brightest row of the rim.
  const lipRow = new Float64Array(M).fill(-1);
  for (let x = PAD + 24; x <= PAD + 119; x++) {
    let best = -1;
    let bestAt = -1;
    for (let y = PAD + 11; y <= PAD + 18; y++) {
      const v = L(y * M + x) * alpha[y * M + x];
      if (v > best) {
        best = v;
        bestAt = y;
      }
    }
    lipRow[x] = bestAt;
  }
  // Smoothed along the rim, so one odd column does not kink the line.
  const lip = (x) => {
    let sum = 0;
    let n = 0;
    for (let i = -5; i <= 5; i++) {
      if (lipRow[x + i] > 0) {
        sum += lipRow[x + i];
        n += 1;
      }
    }
    return n > 0 ? sum / n : -1;
  };
  const lipAt = new Float64Array(M);
  for (let x = 0; x < M; x++) lipAt[x] = lip(x);

  // Outward direction of the silhouette, from a soft copy of the alpha.
  const soft = blur(alpha, M, 2.2);
  const far = blur(alpha, M, 4.5);

  const maps = {metal: new Uint8Array(M * M * 4), rim: new Uint8Array(M * M * 4)};
  const put = (map, i, colour, a) => {
    const o = i * 4;
    map[o] = colour[0];
    map[o + 1] = colour[1];
    map[o + 2] = colour[2];
    map[o + 3] = Math.round(clamp(a) * 255);
  };
  const loLum = (0.2126 * p.lo[0] + 0.7152 * p.lo[1] + 0.0722 * p.lo[2]) / 255;
  const hiLum = (0.2126 * p.hi[0] + 0.7152 * p.hi[1] + 0.0722 * p.hi[2]) / 255;
  for (let y = 1; y < M - 1; y++) {
    for (let x = 1; x < M - 1; x++) {
      const i = y * M + x;
      const a = alpha[i];
      const cx = x - PAD;
      const cy = y - PAD;
      // The emblem keeps the weight it was painted with.
      const laurel = tier === 'gold' && (cx < 24 || cx > 119);
      const emblem = 1 - 0.7 * (1 - smooth(19, 27, Math.hypot(cx - 72, cy - 45)));
      // The handles are a drawn pixel thick at 36 px: light added along them
      // breaks into steps, so they get half of it and keep the picture's own edge.
      const thin = 1 - smooth(20, 28, cx) * (1 - smooth(115, 123, cx));
      // --- metal
      if (a > 0.02) {
        const l = L(i);
        const mean = wideAlpha[i] > 0.05 ? wide[i] / wideAlpha[i] : l;
        let delta = p.clarity * emblem * (l - mean);
        // Dark detail near the silhouette is the outline, not the metal: eased off.
        if (delta < 0) delta *= smooth(0.5, 0.97, wideAlpha[i]) * 0.8 + 0.2;
        const row = lipAt[x];
        if (row > 0) {
          // Lit from the left: the lip is brightest there.
          const across = 1 - 0.45 * smooth(60, 125, cx);
          delta += p.lip * across * bell(y, row, 2.6) * (1 - l);
          delta -= p.under * bell(y, row + 4.6, 2.2) * l;
          // The mouth above the lip: an opening, darker than the rim round it.
          delta -= p.mouth * smooth(row - 9, row - 5.5, y) * (1 - smooth(row - 3.4, row - 2, y)) * l;
        }
        // Gold's laurels keep their dark gaps: light added there fills them.
        if (delta > 0) delta *= laurel ? 0.35 : 1 - 0.5 * thin;
        if (delta > 0) put(maps.metal, i, p.hi, (delta / Math.max(0.08, hiLum - l)) * a);
        else put(maps.metal, i, p.lo, Math.min(p.deepest, -delta / Math.max(0.08, l - loLum)) * a);
      }
      // --- rim: outside the silhouette
      const gx = soft[i + 1] - soft[i - 1];
      const gy = soft[i + M] - soft[i - M];
      const len = Math.hypot(gx, gy);
      if (len > 0.004 && a < 0.98) {
        // The outward normal points down the alpha's slope.
        const facing = (-gx * LIGHT[0] - gy * LIGHT[1]) / len;
        const outside = 1 - a;
        // A whole drawn pixel wide at 36 px: a thinner line broke into steps along
        // the handles.
        const line = clamp((soft[i] - 0.03) / 0.4) * outside;
        const spread = clamp((far[i] - 0.03) / 0.35) * outside;
        // Only where the edge faces left: a light line above the lip was a
        // second rim, and round the laurels it filled their gaps.
        const left = smooth(0.1, 0.6, gx / len);
        if (facing > 0.15) {
          if (!laurel) put(maps.rim, i, p.hi, p.rim * (1 - 0.5 * thin) * smooth(0.15, 0.7, facing) * left * line);
        }
        else if (facing < -0.1) put(maps.rim, i, [0, 0, 0], p.shade * smooth(0.1, 0.7, -facing) * spread);
      }
    }
  }
  return maps;
}

function webp(rgba, quality) {
  return execFileSync(
    'magick',
    // Stored at half size: 80 px for a cup drawn at 36 to 60, and a quarter of the bytes.
    ['-size', `${M}x${M}`, '-depth', '8', 'rgba:-', '-resize', '50%', '-define', 'webp:alpha-quality=90', '-define', 'webp:method=6', '-quality', String(quality), 'webp:-'],
    {input: Buffer.from(rgba), maxBuffer: 1 << 24},
  );
}

const cssDir = process.argv.includes('--css') ? process.argv[process.argv.indexOf('--css') + 1] : null;
if (cssDir) mkdirSync(cssDir, {recursive: true});
const art = {};
for (const tier of Object.keys(TIERS)) {
  const maps = build(tier);
  art[tier] = {};
  for (const [name, rgba] of Object.entries(maps)) {
    const file = webp(rgba, 88);
    writeFileSync(join(OUT, `${tier}_${name}.webp`), file);
    art[tier][name] = `data:image/webp;base64,${file.toString('base64')}`;
    if (cssDir) writeFileSync(join(cssDir, `${tier}_${name}.txt`), art[tier][name]);
    console.log(tier, name, file.length, 'bytes');
  }
}
const entries = Object.entries(art)
  .map(([tier, maps]) => `  ${tier}: {\n${Object.entries(maps).map(([name, url]) => `    ${name}:\n      '${url}',`).join('\n')}\n  },`)
  .join('\n');
writeFileSync(
  join(HERE, '..', '..', 'src', 'cup_light_art.ts'),
  `/**
 * @fileoverview Generated by art/trophies/light.mjs from the cups' pictures;
 * never edited by hand. Light maps for the three cups: transparent pictures
 * that add light and shade over a cup (metal), a keyline down its lit side
 * with a shade on the other (rim).
 */

/** How far a light map reaches past the cup's box, as a share of the box. */
export const CUP_LIGHT_PAD = ${PAD} / ${N};

/** Each cup's light maps as WebP data URLs. */
export const CUP_LIGHT: Record<
  'bronze' | 'silver' | 'gold',
  {metal: string; rim: string}
> = {
${entries}
};
`,
);
