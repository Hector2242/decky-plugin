// Paints the artwork of Sky Day and Sky Night and writes it into the plugin:
//   node art/sky/paint.mjs            (needs ImageMagick's `magick` for WebP)
//   node art/sky/paint.mjs --preview  (only art/sky/preview_*.png, no module)
// The scene is described in SCENE below (CSS px in the card's bottom 288x80):
// clouds are groups of billows, lit from where the sun or moon stands. Edit
// the numbers and run it again; src/decorations/sky_art.ts is never edited by
// hand.

import {execFileSync} from 'node:child_process';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {deflateSync} from 'node:zlib';

const here = dirname(fileURLToPath(import.meta.url));
const W = 288;
const H = 80;
const R = 4; // samples per CSS px while painting
const OUT = 2; // pixels per CSS px in the files
const SOFT = ['mid', 'light', 'veil']; // parts with no edge to keep: one pixel per CSS px
const FINE = 3; // the plane and the satellite: exactly two of theirs to a Deck pixel at Steam's 1.5x

// ---------------------------------------------------------------- the scene
const SCENE = {
  light: [273, 42], // where the sun stands; the clouds are lit from here
  moon: [269.5, 39.5],
  sunRadius: 8.5,
  moonRadius: 12.5,
  // A cloud is drawn as its main billows (x, y, radius), big ones first; the
  // small ones that ride on them are grown.
  // The tower in front of the light: tall at the left, stepping down to the
  // right, so the light sits behind its shoulder. It keeps right of the text.
  tower: [
    [275, 75, 16], [263, 78, 12], [292, 75, 12], [257.5, 75, 6],
    [258.5, 62.5, 7.4], [262.2, 52.5, 6.4], [264.4, 47, 4.6],
    [267.5, 56.5, 6.5], [270.6, 51.4, 3.4], [277.5, 59.5, 7], [288.5, 60.5, 8], [297.5, 55.5, 7],
  ],
  // The near mass behind the icon.
  // (the nearest swell of the cloud sea: one head left of the icon, then
  // lower heads running under it into the deck)
  mass: [
    [-3, 76, 18], [-7, 58.5, 10], [7.5, 61.5, 7.2], [24, 80, 12.5], [45, 84, 11],
    [66, 87, 10], [87, 89.5, 9],
  ],
  // One 288px tile of the distant deck and of the scud that passes in front
  // (their billows are drawn wider than tall: clouds seen from afar).
  far: [
    [22, 81, 3.8], [40, 79, 5.6], [57, 80.5, 4.2], [124, 80.5, 4], [140, 77, 6.8],
    [158, 79, 5], [173, 81.5, 3.4], [228, 79.5, 5.2], [246, 76.5, 7.2],
    [265, 80, 4.4],
  ],
  mid: [
    [60, 37.6, 2.6], [70, 36, 4.4], [83, 34.4, 6.4], [97, 36, 4.6], [107, 37.2, 2.9], [116, 37.9, 1.8],
    [184, 53, 2.4], [194, 51.6, 4.2], [207, 50.2, 5.8], [220, 51.6, 3.8], [229, 52.8, 2.2],
    [147, 21.4, 1.8], [154, 20.6, 2.9], [162, 21.2, 1.9],
  ],
  near: [[30, 86.5, 7], [52, 88.5, 8.5], [150, 87.5, 7.5], [172, 89.5, 9], [196, 89, 7], [250, 89.5, 7]],
  // High cirrus: from, through, to, half width, strength.
  cirrus: [
    [[30, 10], [150, 5], [258, 11], 2.2, 0.18],
    [[176, 6], [240, 3.5], [294, 8.5], 2.2, 0.2],
    [[-4, 21], [8, 12.5], [46, 9.5], 2, 0.14],
    [[84, 32], [170, 25], [250, 36], 4.2, 0.05],
  ],
  // Fields of high flakes (cirrocumulus): centre, radii, turn, strength.
  ripples: [
    [208, 8.6, 30, 7.2, -0.12, 0.2],
    [126, 2.6, 30, 3, 0.06, 0.11],
  ],
  // The airliner: its nose, its length, how steeply it climbs (degrees) and
  // how far its trails can be seen. It flies left; the page moves the whole
  // picture along the same line, so the trails lie where it has been.
  plane: {nose: [212, 34], length: 22, climb: 5, trail: 92},
  // The satellite: its middle and the span of its wings.
  satellite: {at: [214, 32], span: 30},
};

// Two ridges stand out of the cloud sea: [x, height, half width] of each
// peak. The nearer one carries the observatory on its summit.
const RANGE = {
  far: {base: 80, seed: 71, peaks: [[-10, 14, 36], [36, 18, 30], [84, 13, 26], [126, 20, 34], [172, 14, 28], [206, 12, 22], [258, 15, 34], [304, 13, 30]]},
  // (its fourth peak is the observatory's hill: round-topped, a fourth value)
  near: {base: 87, seed: 73, peaks: [[14, 10, 44], [92, 13.5, 46], [158, 11.5, 36], [228, 19.5, 40, 1], [296, 12, 40]]},
};
const DOME = {x: 228, r: 3.8};

// The Plough, east to west: degrees on the sky (x east-left, y down), and how
// bright. It lies above the icon, turned as it stands in an autumn evening.
const PLOUGH = [
  [-23.6, -49.3, 0.85], [-20.2, -54.9, 0.7], [-16.0, -56.0, 0.9],
  [-10.5, -57.0, 0.42], [-7.4, -53.7, 0.62], [0, -56.4, 0.66],
  [-0.2, -61.75, 0.88],
];

const DAY = {
  sky: ['#3D7EAE', '#5EA6D6'],
  ramp: [[0, [118, 148, 202]], [0.3, [158, 184, 226]], [0.55, [200, 217, 242]], [0.8, [236, 242, 251]], [1, [255, 254, 248]]],
  rim: [255, 251, 236],
  glow: [255, 236, 198],
  haze: [176, 208, 240],
  veil: [232, 239, 250],
  cirrus: [255, 255, 255],
  key: 0.95,
  cut: 0.72,
  lining: 1,
  warm: 1,
  mist: 'rgb(224 238 252 / 0.34)',
  range: {
    far: {shade: [58, 96, 150], lit: [214, 218, 224], alpha: 0.26, fadeFrom: 66},
    near: {shade: [30, 64, 118], lit: [170, 186, 204], alpha: 0.46, fadeFrom: 73},
  },
  dome: {shade: [74, 110, 168], lit: [244, 244, 240], alpha: 0.92},
};
const NIGHT = {
  sky: ['#1D1F2C', '#2A2D3E'],
  ramp: [[0, [10, 14, 48]], [0.3, [17, 25, 68]], [0.55, [27, 40, 94]], [0.8, [46, 66, 130]], [1, [86, 112, 178]]],
  rim: [222, 232, 255],
  glow: [150, 176, 246],
  haze: [70, 86, 156],
  veil: [150, 170, 232],
  cirrus: [150, 172, 240],
  cirrusGain: 0.5,
  key: 0.36,
  cut: 0.3,
  lining: 1.5,
  warm: 0.8,
  rippleGain: 0.4,
  mist: 'rgb(84 102 176 / 0.24)',
  range: {
    far: {shade: [10, 14, 46], lit: [70, 90, 164], alpha: 0.44, fadeFrom: 70},
    near: {shade: [5, 7, 28], lit: [44, 60, 128], alpha: 0.8, fadeFrom: 78},
  },
  dome: {shade: [6, 8, 30], lit: [118, 138, 206], alpha: 0.94},
};

// ------------------------------------------------------------------- maths
const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const mix = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash(ix, iy, seed) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
// Value noise with `cells` cells across the 288px frame; it repeats there, so
// a drifting tile has no seam.
function noise(x, y, cells, seed) {
  const size = W / cells;
  const [u, v] = [x / size, y / size];
  const [x0, y0] = [Math.floor(u), Math.floor(v)];
  const [fx, fy] = [u - x0, v - y0];
  const [sx, sy] = [fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)];
  const wrap = (i) => ((i % cells) + cells) % cells;
  const a = hash(wrap(x0), y0, seed);
  const b = hash(wrap(x0 + 1), y0, seed);
  const c = hash(wrap(x0), y0 + 1, seed);
  const d = hash(wrap(x0 + 1), y0 + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
function fbm(x, y, cells, seed, octaves = 3) {
  let [sum, amp, total] = [0, 0.5, 0];
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise(x, y, cells << i, seed + i * 31);
    total += amp;
    amp *= 0.5;
  }
  return sum / total;
}

// --------------------------------------------------------------- pictures
// A picture covers a CSS-px window at R samples per px: colour 0..255, alpha.
function picture(x0, y0, w, h, r = R) {
  const [cols, rows] = [Math.round(w * r), Math.round(h * r)];
  return {x0, y0, w, h, r, cols, rows, rgba: new Float32Array(cols * rows * 4)};
}
function paint(pic, fn) {
  for (let j = 0; j < pic.rows; j++) {
    for (let i = 0; i < pic.cols; i++) {
      const out = fn(pic.x0 + (i + 0.5) / pic.r, pic.y0 + (j + 0.5) / pic.r, i, j);
      if (out) pic.rgba.set(out, (j * pic.cols + i) * 4);
    }
  }
  return pic;
}
function over(dst, src, dx = 0, alpha = 1) {
  // Lays src on dst (both at R); dx shifts it, and a tile wraps.
  for (let j = 0; j < src.rows; j++) {
    const y = j + Math.round((src.y0 - dst.y0) * R);
    if (y < 0 || y >= dst.rows) continue;
    for (let i = 0; i < src.cols; i++) {
      let x = i + Math.round((src.x0 + dx - dst.x0) * R);
      if (src.tile) x = ((x % dst.cols) + dst.cols) % dst.cols;
      if (x < 0 || x >= dst.cols) continue;
      const [s, d] = [(j * src.cols + i) * 4, (y * dst.cols + x) * 4];
      const a = src.rgba[s + 3] * alpha;
      if (a <= 0) continue;
      const b = dst.rgba[d + 3] * (1 - a);
      const t = a + b;
      for (let k = 0; k < 3; k++) dst.rgba[d + k] = (src.rgba[s + k] * a + dst.rgba[d + k] * b) / t;
      dst.rgba[d + 3] = t;
    }
  }
  return dst;
}
// To 8-bit pixels at `scale` pixels per CSS px, with a little dither so the
// soft glows do not band.
function pixels(pic, scale) {
  const f = pic.r / scale;
  const [w, h] = [pic.cols / f, pic.rows / f];
  const out = Buffer.alloc(w * h * 4);
  const rnd = rng(7);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let [r, g, b, a] = [0, 0, 0, 0];
      for (let j = 0; j < f; j++) {
        for (let i = 0; i < f; i++) {
          const s = ((y * f + j) * pic.cols + x * f + i) * 4;
          const al = pic.rgba[s + 3];
          r += pic.rgba[s] * al;
          g += pic.rgba[s + 1] * al;
          b += pic.rgba[s + 2] * al;
          a += al;
        }
      }
      const o = (y * w + x) * 4;
      const d = rnd() - rnd();
      if (a > 0) {
        out[o] = clamp(Math.round(r / a + d * 0.6), 0, 255);
        out[o + 1] = clamp(Math.round(g / a + d * 0.6), 0, 255);
        out[o + 2] = clamp(Math.round(b / a + d * 0.6), 0, 255);
      }
      const alpha = (a / (f * f)) * 255;
      out[o + 3] = alpha < 0.6 ? 0 : clamp(Math.round(alpha), 0, 255); // no dither: it doubles the file
    }
  }
  return {w, h, data: out};
}
const CRC = [...Array(256).keys()].map((n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function png({w, h, data}) {
  const chunk = (type, body) => {
    const td = Buffer.concat([Buffer.from(type), body]);
    let c = 0xffffffff;
    for (const byte of td) c = CRC[(c ^ byte) & 255] ^ (c >>> 8);
    const [len, crc] = [Buffer.alloc(4), Buffer.alloc(4)];
    len.writeUInt32BE(body.length);
    crc.writeUInt32BE((c ^ 0xffffffff) >>> 0);
    return Buffer.concat([len, td, crc]);
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head.set([8, 6, 0, 0, 0], 8);
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) data.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', head),
    chunk('IDAT', deflateSync(raw, {level: 9})),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ------------------------------------------------------------------ clouds
// Smaller billows ride on the upper side of each one, and smaller ones on
// those: the cauliflower of a cumulus.
function grow(mains, seed, {generations = 2, density = 0.5} = {}) {
  const rnd = rng(seed);
  const out = [];
  const add = (x, y, r, z, level) => {
    out.push([x, y, r, z]);
    if (level >= generations || r < 3.4) return;
    for (let n = Math.round(r * density); n > 0; n--) {
      const turn = -Math.PI * (0.04 + 0.92 * rnd()); // somewhere over the top
      const tilt = (0.62 + 0.36 * rnd()) * (Math.PI / 2);
      const child = r * (0.3 + 0.26 * rnd() ** 1.6);
      const reach = r * 0.86 * Math.sin(tilt);
      add(x + reach * Math.cos(turn), y + reach * Math.sin(turn), child, z + r * 0.5 * Math.cos(tilt), level + 1);
    }
  };
  for (const [x, y, r] of mains) add(x, y, r, 0, 0);
  return out;
}
const smax = (a, b, k) => Math.max(a, b) + (Math.max(k - Math.abs(a - b), 0) ** 2 * 0.25) / k;

// Two fields over a window: how far each point lies inside the cloud's
// outline, and how high its surface stands there. The billows melt into one
// another, and both fields are pushed about by noise so no edge is an arc.
function form(blobs, pic, seed, {tile, stretch = 1, wander = 3, squash = 1}) {
  const n = pic.cols * pic.rows;
  const [inside, height] = [new Float32Array(n).fill(-9), new Float32Array(n)];
  for (const [bx, by, br, bz] of blobs) {
    for (const shift of tile ? [-W, 0, W] : [0]) {
      const cx = bx + shift;
      const i0 = Math.max(0, Math.floor((cx - (br + 4) * stretch - pic.x0) * R));
      const i1 = Math.min(pic.cols - 1, Math.ceil((cx + (br + 4) * stretch - pic.x0) * R));
      const j0 = Math.max(0, Math.floor((by - br - 4 - pic.y0) * R));
      const j1 = Math.min(pic.rows - 1, Math.ceil((by + br + 4 - pic.y0) * R));
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          // A squashed billow is round above and nearly flat below.
          const dy = pic.y0 + (j + 0.5) / R - by;
          const d2 = ((pic.x0 + (i + 0.5) / R - cx) / stretch) ** 2 + (dy > 0 ? dy * squash : dy) ** 2;
          const k = j * pic.cols + i;
          inside[k] = smax(inside[k], br - Math.sqrt(d2), 2.6);
          if (d2 < br * br) height[k] = smax(height[k], bz + br * 0.8 * (1 - d2 / (br * br)), 1.8);
        }
      }
    }
  }
  const at = (field, x, y) => {
    let [u, v] = [(x - pic.x0) * R - 0.5, (y - pic.y0) * R - 0.5];
    if (tile) u = ((u % pic.cols) + pic.cols) % pic.cols;
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const [fx, fy] = [u - i, v - j];
    const get = (a, b) => {
      const col = tile ? (a + pic.cols) % pic.cols : clamp(a, 0, pic.cols - 1);
      return field[clamp(b, 0, pic.rows - 1) * pic.cols + col];
    };
    return mix(mix(get(i, j), get(i + 1, j), fx), mix(get(i, j + 1), get(i + 1, j + 1), fx), fy);
  };
  const [insideOut, heightOut] = [new Float32Array(n), new Float32Array(n)];
  for (let j = 0; j < pic.rows; j++) {
    for (let i = 0; i < pic.cols; i++) {
      const [x, y] = [pic.x0 + (i + 0.5) / R, pic.y0 + (j + 0.5) / R];
      const wx = wander * (fbm(x, y, 19, seed, 2) - 0.5) + 0.8 * (fbm(x, y, 72, seed + 5, 2) - 0.5);
      const wy = wander * (fbm(x, y, 19, seed + 9, 2) - 0.5) + 0.8 * (fbm(x, y, 72, seed + 14, 2) - 0.5);
      insideOut[j * pic.cols + i] = at(inside, x + wx, y + wy);
      heightOut[j * pic.cols + i] = at(height, x + wx, y + wy);
    }
  }
  return {inside: insideOut, height: heightOut};
}

// Five soft planes of light, as a gouache cloud is painted.
const planes = (v, soft = 0.3) => {
  const x = clamp(v) * 5;
  const i = Math.min(4, Math.floor(x));
  return (i + sstep(0.5 - soft, 0.5 + soft, x - i)) / 5;
};
const ramp = (stops, v) => {
  for (let i = 1; i < stops.length; i++) {
    if (v <= stops[i][0]) {
      return mix3(stops[i - 1][1], stops[i][1], (v - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]));
    }
  }
  return stops[stops.length - 1][1];
};

// Lights a cloud. Near the light it is seen against it: a hot rim, light
// soaking through its thin parts, a cool face. Far from it the light falls on
// its side. `part` picks the still body or only the light that comes and goes.
function cloud(pic, blobs, seed, tone, o) {
  const {inside, height} = form(blobs, pic, seed, o);
  const [lx, ly] = SCENE.light;
  const k = (i, j) => clamp(j, 0, pic.rows - 1) * pic.cols + (o.tile ? (i + pic.cols) % pic.cols : clamp(i, 0, pic.cols - 1));
  pic.tile = o.tile;
  return paint(pic, (x, y, i, j) => {
    // Toward its base a cloud frays.
    const frayed = o.fray * (fbm(x, y, 58, seed + 40, 3) - 0.35) * sstep(o.frayFrom, o.frayFrom + 10, y);
    const s = inside[k(i, j)] - Math.max(0, frayed);
    const soft = mix(o.edge, o.softEdge, sstep(o.frayFrom - 4, o.frayFrom + 8, y));
    const cover = sstep(0, soft, s);
    if (cover <= 0) return null;
    const hx = (height[k(i + 1, j)] - height[k(i - 1, j)]) * (R / 2);
    const hy = (height[k(i, j + 1)] - height[k(i, j - 1)]) * (R / 2);
    const len = Math.hypot(hx, hy, 1);
    const [nx, ny, nz] = [-hx / len, -hy / len, 1 / len];
    let [dx, dy] = o.side ? o.side : [lx - x, ly - y];
    const dist = o.side ? 400 : Math.hypot(dx, dy);
    [dx, dy] = [dx / Math.hypot(dx, dy), dy / Math.hypot(dx, dy)];
    const against = 1 - sstep(34, 170, dist); // seen against the light
    const lift = mix(0.3, -0.3, against);
    const lit = Math.max(0, (nx * dx + ny * dy) * Math.cos(lift) + nz * Math.sin(lift));
    const near = clamp(2.4 / (1 + (dist / 30) ** 2));
    // The outline's own slope: which way the cloud's edge faces.
    const ox = inside[k(i - 2, j)] - inside[k(i + 2, j)];
    const oy = inside[k(i, j - 2)] - inside[k(i, j + 2)];
    const facing = clamp((ox * dx + oy * dy) / (Math.hypot(ox, oy) + 1e-4));
    const lining = (1 - sstep(0.1, o.rimWidth ?? 1.8, s)) * facing ** 0.8;
    const rim = clamp(tone.lining * lining + 0.7 * clamp((lit - 0.1) * 1.6)) * against * near + (o.sheen ?? 0) * lining;
    const thick = sstep(1.5, 9, height[k(i, j)]);
    const low = sstep(o.base - 18, o.base, y);
    const grain = (fbm(x, y, 96, seed + 77, 2) - 0.5) * 0.04;
    const v = 0.33 + 0.14 * -ny + tone.key * lit - 0.08 * thick * against - 0.14 * low + grain + (o.lift ?? 0);
    const shaped = mix(v, planes(v, 0.24), tone.cut);
    const through = Math.exp(-Math.max(s, 0) / 2.4) * Math.exp(-dist / 22) * 1.6;
    if (o.part === 'light') {
      const a = clamp(rim * 0.6 + through * 0.5) * cover;
      return a > 0.004 ? [...mix3(tone.rim, tone.glow, clamp(through / (rim + through + 0.001)) * 0.7), a] : null;
    }
    let colour = ramp(tone.ramp, shaped);
    colour = mix3(colour, tone.rim, clamp(rim * 0.5));
    colour = mix3(colour, tone.glow, clamp(through * 0.3));
    colour = mix3(colour, tone.glow, clamp((o.warm ?? 0) * tone.warm * lit));
    colour = mix3(colour, tone.haze, o.haze);
    return [...colour, cover * o.alpha * mix(o.shadeAlpha, 1, clamp(shaped))];
  });
}

// Fibrous strokes of high cloud along curves.
function strokes(pic, list, colour, seed) {
  const curves = list.map(([from, via, to, width, strength]) => {
    const pts = [...Array(33).keys()].map((n) => {
      const t = n / 32;
      return [0, 1].map((c) => (1 - t) ** 2 * from[c] + 2 * t * (1 - t) * via[c] + t * t * to[c]);
    });
    return {pts, width, strength, length: Math.hypot(to[0] - from[0], to[1] - from[1])};
  });
  return paint(pic, (x, y) => {
    let alpha = 0;
    for (const [index, {pts, width, strength, length}] of curves.entries()) {
      let [best, at, side] = [1e9, 0, 1];
      for (let n = 0; n < 32; n++) {
        const [ax, ay] = pts[n];
        const [bx, by] = [pts[n + 1][0] - ax, pts[n + 1][1] - ay];
        const u = clamp(((x - ax) * bx + (y - ay) * by) / (bx * bx + by * by));
        const d = Math.hypot(x - ax - bx * u, y - ay - by * u);
        if (d < best) [best, at, side] = [d, (n + u) / 32, Math.sign(bx * (y - ay) - by * (x - ax))];
      }
      const span = width * (0.3 + 0.7 * Math.sin(Math.PI * at) ** 0.8);
      const across = best / span;
      if (across > 2.4) continue;
      const fibre = sstep(0.3, 0.7, fbm(at * length * 0.9 + index * 90, side * best * 16 + 200, 20, seed, 3));
      const ends = sstep(0, 0.14, at) * sstep(1, 0.82, at);
      alpha = Math.max(alpha, strength * Math.exp(-across * across * 1.5) * ends * (0.22 + 0.78 * fibre) * sstep(pic.y0, pic.y0 + 3, y));
    }
    return alpha > 0.003 ? [...colour, alpha] : null;
  });
}

// The thin cloud that crosses the light: a low lens of vapour, thick in the
// middle, uneven, fraying to nothing with no edge anywhere.
function wisp(pic, colour, seed) {
  return paint(pic, (x, y) => {
    const [u, v] = [(x - pic.x0) / pic.w - 0.5, (y - pic.y0) / pic.h - 0.5];
    const lump = (cx, cy, rx, ry) => Math.exp(-(((u - cx) / rx) ** 2 + ((v - cy) / ry) ** 2));
    const lens = Math.min(1, lump(-0.15, 0.07, 0.2, 0.2) + 0.9 * lump(0.09, -0.1, 0.16, 0.17) + 0.7 * lump(0.29, 0.08, 0.11, 0.14));
    const lumps = fbm(x * 0.7, y * 1.9, 11, seed, 3);
    const fray = fbm(x * 1.6 + 50, y * 4 + 50, 7, seed + 9, 2);
    const edge = sstep(0.5, 0.36, Math.abs(u)) * sstep(0.5, 0.3, Math.abs(v));
    const alpha = clamp((lens * (0.5 + 1.05 * lumps) - 0.17 - 0.16 * fray) * 1.5) * 0.78 * edge;
    return alpha > 0.004 ? [...colour, alpha] : null;
  });
}

// A field of cirrocumulus: rows of small flakes, high and far.
function ripples(pic, fields, colour, gain, seed) {
  return paint(pic, (x, y) => {
    let alpha = 0;
    for (const [cx, cy, rx, ry, turn, strength] of fields) {
      const [dx, dy] = [x - cx, y - cy];
      const [u, v] = [dx * Math.cos(turn) + dy * Math.sin(turn), -dx * Math.sin(turn) + dy * Math.cos(turn)];
      const edge = 1 - Math.hypot(u / rx, v / ry);
      if (edge <= 0) continue;
      const patch = sstep(0, 0.55, edge) * sstep(0.28, 0.6, fbm(x, y, 20, seed, 2));
      // Flakes: small cells, longer along the rows, in loose ranks.
      const flake = sstep(0.5, 0.74, noise(u * 0.62 + 300, v * 1.5 + 300, 110, seed + 5));
      const ranks = 0.55 + 0.45 * Math.sin(((v + (fbm(x, y, 30, seed + 7, 2) - 0.5) * 3) / 3.1) * 2 * Math.PI);
      alpha = Math.max(alpha, strength * gain * patch * flake * ranks * sstep(pic.y0, pic.y0 + 2.5, y));
    }
    return alpha > 0.004 ? [...colour, alpha] : null;
  });
}

// --------------------------------------------------------------- the range
// A ridge's skyline at x, and the summit that x belongs to.
function ridge({base, seed, peaks}, x) {
  let [rise, peak, summit] = [0, 0, 0];
  for (const [index, [px, h, w, round]] of peaks.entries()) {
    // No two flanks alike: one side of each peak runs out longer.
    const t = Math.abs(x - px) / (w * ((x < px) === (index % 2 === 0) ? 1.25 : 0.82));
    const up = t >= 1 ? 0 : round ? h * (1 - t * t) ** 1.2 : h * (1 - t) ** 1.35;
    if (up > rise) [rise, peak, summit] = [up, px, h];
  }
  // The observatory's ground is even.
  const even = peaks === RANGE.near.peaks ? sstep(7, 15, Math.abs(x - DOME.x)) : 1;
  const rough = (fbm(x, 0, 40, seed, 3) - 0.5) * 3.6 * sstep(0, 3, rise) * even;
  return {top: base - rise - rough, peak, crest: base - summit};
}
function range(pic, spec, look) {
  return paint(pic, (x, y) => {
    const {top, peak, crest} = ridge(spec, x);
    if (y < top) return null;
    // A spur runs down from each summit: the side toward the light is lit.
    const spur = x - peak - (y - crest) * 0.45 + (fbm(x, y, 44, spec.seed + 9, 2) - 0.5) * 8;
    const lit = sstep(-1, 1, spur) * (1 - 0.5 * sstep(top + 3, top + 12, y));
    const fade = 1 - sstep(look.fadeFrom, spec.base - 1, y);
    // One alpha for the whole ridge: the light is in the colour alone, which keeps the file small.
    return [...mix3(look.shade, look.lit, lit), look.alpha * fade];
  });
}
// A dome on its drum, a lower building beside it and a small second dome,
// each standing on the ground under it.
function observatory(pic, tone, night) {
  const ground = (x) => ridge(RANGE.near, x).top + 0.45;
  const domes = [[DOME.x, ground(DOME.x), DOME.r, 2.4], [DOME.x + 8.6, ground(DOME.x + 8.6), 1.9, 1.3]];
  const hall = {from: DOME.x - 8.8, to: DOME.x - DOME.r + 0.5, foot: ground(DOME.x - 6)};
  const lamp = [DOME.x - 6.6, hall.foot - 1.15];
  return paint(pic, (x, y) => {
    let out = null;
    if (x >= hall.from && x <= hall.to && y >= hall.foot - 2.1 && y <= hall.foot + 0.6) {
      out = [...mix3(tone.dome.shade, tone.dome.lit, y < hall.foot - 1.6 ? 0.5 : 0.22), tone.dome.alpha];
    }
    for (const [cx, base, r, drum] of domes) {
      const [u, v] = [(x - cx) / r, (y - (base - drum)) / r];
      const inDome = v <= 0 && Math.hypot(u, v) <= 1;
      const inDrum = v > 0 && y <= base + 0.5 && Math.abs(u) <= 0.94;
      if (!inDome && !inDrum) continue;
      // Round to the light on its right; the shutter is a dark slit.
      let lit = clamp(0.42 + 0.62 * u - 0.25 * v) * (inDrum ? 0.8 : 1);
      if (inDome && Math.abs(u - 0.28) < 0.13 && r > 3) lit *= 0.3;
      if (night) lit = sstep(0.62, 0.95, u * 0.9 - v * 0.35) * 0.8;
      out = [...mix3(tone.dome.shade, tone.dome.lit, lit), tone.dome.alpha];
    }
    if (night) {
      // Someone is working late: one warm window and its light on the air.
      const d2 = (x - lamp[0]) ** 2 + ((y - lamp[1]) * 1.25) ** 2;
      if (Math.abs(x - lamp[0]) <= 0.8 && Math.abs(y - lamp[1]) <= 0.6) return [255, 204, 128, 1];
      const glow = 0.6 * Math.exp(-d2 / 4) + 0.16 * Math.exp(-d2 / 26);
      if (out) return [...mix3(out.slice(0, 3), [255, 176, 96], clamp(glow * 1.4)), out[3]];
      return glow > 0.01 ? [255, 176, 96, glow * 0.55] : null;
    }
    return out;
  });
}

// ------------------------------------------------------------- sun and moon
function sun(pic) {
  const [lx, ly] = SCENE.light;
  const r = SCENE.sunRadius;
  return paint(pic, (x, y) => {
    const d = Math.hypot(x - lx, y - ly);
    const disc = sstep(r + 0.45, r - 0.45, d);
    // The glare falls away fast and has no edge of its own.
    const out = Math.max(0, d - r);
    const glare = (0.24 * Math.exp(-out / 2.6) + 0.15 * Math.exp(-out / 10) + 0.05 * Math.exp(-out / 26)) * sstep(0, 14, y);
    const colour = mix3([255, 205, 108], [255, 252, 219], clamp(1 - (d / r) ** 4));
    const air = (0.22 + 0.1 * sstep(30, 52, y)) * Math.exp(-d / 46) * sstep(196, 276, x) * sstep(0, 22, y);
    const a = disc + (1 - disc) * clamp(glare + air);
    return a > 0.004 ? [...mix3(mix3([255, 236, 190], [176, 222, 252], clamp(air / (glare + air + 0.001))), colour, disc), a] : null;
  });
}

const SEAS = [
  [0.72, -0.3, 0.14, 0.1], [0.62, 0.1, 0.15, 0.17], [0.42, 0.28, 0.1, 0.1],
  [0.38, -0.15, 0.2, 0.17], [0.22, -0.45, 0.18, 0.17], [-0.25, -0.55, 0.3, 0.26],
  [-0.62, -0.15, 0.3, 0.36], [-0.2, 0.38, 0.2, 0.16], [-0.5, 0.42, 0.11, 0.11],
];
function moon(pic) {
  const [lx, ly] = SCENE.moon;
  const r = SCENE.moonRadius;
  const tilt = (35 * Math.PI) / 180; // the lit limb points down to the right
  const phase = (111 * Math.PI) / 180;
  const sunward = [Math.sin(phase) * Math.cos(tilt), Math.sin(phase) * Math.sin(tilt), Math.cos(phase)];
  const lobe = [lx + r * 0.5 * Math.cos(tilt), ly + r * 0.5 * Math.sin(tilt)];
  return paint(pic, (x, y) => {
    const [u, v] = [(x - lx) / r, (y - ly) / r];
    const d = Math.hypot(u, v);
    // Moonlight in thin air: it hangs about the lit limb, uneven, no ring.
    const out = Math.max(0, Math.hypot(x - lobe[0], y - lobe[1]) - r * 0.55);
    const air = 0.6 + 0.8 * fbm(x, y, 16, 300, 3);
    const glow = (0.2 * Math.exp(-out / 3.6) + 0.07 * Math.exp(-out / 12)) * air * sstep(pic.y0, pic.y0 + 10, y);
    const disc = sstep(1 + 0.4 / r, 1 - 0.4 / r, d);
    if (disc <= 0) return glow > 0.004 ? [176, 198, 255, glow] : null;
    const w = Math.sqrt(Math.max(0, 1 - d * d));
    // The seas, turned with the disc.
    const [mu, mv] = [u * Math.cos(tilt) + v * Math.sin(tilt), -u * Math.sin(tilt) + v * Math.cos(tilt)];
    let sea = 0;
    for (const [sx, sy, rx, ry] of SEAS) {
      sea = Math.max(sea, sstep(1.15, 0.55, Math.hypot((mu - sx) / rx, (mv - sy) / ry)));
    }
    const rough = fbm(x * 1.3, y * 1.3, 60, 310, 3) - 0.5;
    sea = clamp(sea + rough * 0.3);
    const facing = u * sunward[0] + v * sunward[1] + w * sunward[2];
    const lit = sstep(-0.01, 0.055, facing);
    const day = mix3([255, 251, 240], [214, 211, 204], sstep(0.25, 0.9, sea) * 0.42).map((c) => c * (0.86 + 0.14 * clamp(facing * 2.5)));
    const earthlit = mix3([33, 43, 94], [24, 32, 76], sea * 0.8).map((c) => c * (0.93 + 0.1 * (1 - w)));
    const colour = mix3(earthlit, day, lit);
    const a = disc + (1 - disc) * glow;
    return [...mix3([176, 198, 255], colour, Math.max(disc, 1 - lit)), a];
  });
}

// Stars cluster in loose drifts, thinning only in moonlight and horizon haze.
function stars(pic) {
  const rnd = rng(2026);
  const [lx, ly] = SCENE.moon;
  const list = [];
  const room = (x, y) =>
    (1 - 0.8 * sstep(6, 62, y)) * sstep(17, 42, Math.hypot(x - lx, y - ly));
  let [px, py] = [40, 10];
  for (let n = 0; list.length < 78 && n < 5000; n++) {
    const drift = rnd() < 0.45;
    const [x, y] = drift ? [px + (rnd() - 0.5) * 22, py + (rnd() - 0.5) * 9] : [rnd() * W, rnd() * H];
    if (x < 1 || x > W - 1 || y < 1 || y > H - 1 || rnd() > room(x, y)) continue;
    [px, py] = [x, y];
    list.push([x, y, rnd() ** 3.4, rnd()]);
  }
  // The Plough, turned 22 degrees, 1.9px to the degree.
  const [cos, sin] = [Math.cos(0.384), Math.sin(0.384)];
  const plough = PLOUGH.map(([x, y, b], i) => [7 + (x * cos - y * sin + 3.39) * 1.9, 2.6 + (x * sin + y * cos + 58.47) * 1.9, [0, 2, 6].includes(i) ? b * 0.55 : b, 0.5]);
  plough.push([plough[1][0] - 1.5, plough[1][1] - 1.1, 0.16, 0.5]); // Alcor rides with Mizar
  const venus = [253, 32.5, 1.25, 0.5];
  // Stars that waver are painted dim: the page adds their light back.
  const wavering = [[4.5, 31], [283.5, 7.5], [9, 46]];
  // A small tight cluster, after the Pleiades, in the gap before the pill.
  const cluster = [[0, 0, 0.62], [-1.9, 0.5, 0.42], [-2.1, -0.4, 0.26], [1.9, 0.6, 0.42], [1.5, -0.9, 0.4], [0.9, 1.1, 0.36], [2, -1.7, 0.32]]
    .map(([dx, dy, bright]) => [201 + dx * 1.15, 8 + dy * 1.15, bright, 0.9]);
  const all = [...list, ...plough, venus, ...cluster, ...wavering.map(([x, y]) => [x, y, 0.42, 0.5])];
  paint(pic, (x, y) => {
    let [r, g, b, a] = [0, 0, 0, 0];
    for (const [sx, sy, bright, warmth] of all) {
      const d2 = (x - sx) ** 2 + (y - sy) ** 2;
      if (d2 > 9) continue;
      const size = 0.3 + 0.36 * Math.min(bright, 1.4);
      const dim = 1 - 0.55 * sstep(48, 80, sy);
      const al = clamp(0.22 + 0.78 * bright) * dim * (Math.exp(-d2 / (2 * size * size)) + 0.12 * bright * Math.exp(-d2 / 2.6));
      const tint = warmth < 0.2 ? [255, 232, 206] : warmth > 0.75 ? [196, 214, 255] : [238, 243, 255];
      if (al > a) [r, g, b, a] = [...tint, al];
    }
    const dust = 0.1 * Math.exp(-((x - 201.3) ** 2 + (y - 8) ** 2) / 14);
    if (dust > a) [r, g, b, a] = [176, 200, 255, dust];
    return a > 0.01 ? [r, g, b, clamp(a)] : null;
  });
  return {plough, wavering};
}

// ------------------------------------------- the airliner and the satellite
// Two small solids, ray marched, so their light and foreshortening are true.
// A solid gives [distance, material] for a point in lengths of its own.
const RAD = Math.PI / 180;
const unit = (v) => v.map((c) => c / Math.hypot(...v));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const along = (p, v, t) => [p[0] + v[0] * t, p[1] + v[1] * t, p[2] + v[2] * t];
const nearest = (parts) => parts.reduce((a, b) => (b[0] < a[0] ? b : a));
const brick = (x, y, z, a, b, c) => {
  const [u, v, w] = [Math.abs(x) - a, Math.abs(y) - b, Math.abs(z) - c];
  return Math.hypot(Math.max(u, 0), Math.max(v, 0), Math.max(w, 0)) + Math.min(Math.max(u, v, w), 0);
};

// Looks at a solid from `yaw` round it and `above` it (degrees), its left end
// tipped up by `tip`. `shade` colours a point from its normal, its material
// and what the light does there.
function view(solid, shade, {at, size, yaw, above, tip, light}) {
  const [sy, cy, sa, ca] = [Math.sin(yaw * RAD), Math.cos(yaw * RAD), Math.sin(above * RAD), Math.cos(above * RAD)];
  const lean = -tip * RAD - Math.atan2(sy * sa, cy);
  const [sl, cl] = [Math.sin(lean), Math.cos(lean)];
  const turned = ([x, y, z]) => {
    const [a, b] = [x * cl + y * sl, y * cl - x * sl];
    const c = z * ca - b * sa;
    return [a * cy - c * sy, b * ca + z * sa, a * sy + c * cy];
  };
  const [ray, sun, up] = [[0, 0, -1], unit(light), [0, 1, 0]].map(turned);
  return (x, y) => {
    const from = turned([(x - at[0]) / size, (at[1] - y) / size, 6]);
    for (let t = 4; t < 8; ) {
      const p = along(from, ray, t);
      const [far, material] = solid(p);
      if (far > 0.0012) {
        t += far;
        continue;
      }
      const slope = (axis) => solid(along(p, axis, 0.002))[0] - solid(along(p, axis, -0.002))[0];
      const normal = unit([slope([1, 0, 0]), slope([0, 1, 0]), slope([0, 0, 1])]);
      let open = 1;
      for (let s = 0.04; s < 4 && open === 1; s += 0.03) if (solid(along(p, sun, s))[0] < 0.002) open = 0.45;
      const lit = (n) => Math.max(0, dot(n, sun)) * open;
      const half = unit(along(sun, ray, -1));
      return [...shade(p, normal, material, {lit, gleam: (n) => Math.max(0, dot(n, half)) * open, up: (n) => 0.5 + 0.5 * dot(n, up)}).map((c) => clamp(c, 0, 255)), 1];
    }
    return null;
  };
}

// A twin jet, nose to the left, one long.
function jet([x, y, z]) {
  const w = Math.abs(z);
  const aft = clamp((x - 0.14) / 0.36);
  const nose = clamp((-0.37 - x) / 0.13);
  const girth = 0.054 * (nose > 0 ? Math.sqrt(1 - nose * nose) : 1 - 0.86 * aft ** 1.5);
  // A swept, tapered surface: how far out, chord at the root and tip, where it
  // starts, its sweep, height, dihedral and thickness.
  const blade = (out, root, end, front, sweep, height, rise, thick) => {
    const s = clamp(w / out);
    const chord = mix(root, end, s);
    const back = x - front - w * Math.tan(sweep * RAD);
    return Math.max(-back, back - chord, Math.abs(y - height - w * Math.tan(rise * RAD)) - thick * (1 - 0.55 * s), w - out) * 0.55;
  };
  const fin = x - 0.315 - (y - 0.03) * Math.tan(41 * RAD);
  const pod = x + 0.085;
  return nearest([
    [Math.max(Math.hypot(y - 0.034 * aft ** 1.4 + 0.008 * nose ** 2, z) - girth, Math.abs(x) - 0.5) * 0.75, 'body'],
    [blade(0.47, 0.2, 0.05, -0.12, 29, -0.026, 6, 0.011), 'wing'],
    [blade(0.18, 0.1, 0.042, 0.385, 34, 0.034, 7, 0.006), 'wing'],
    [Math.max(w - 0.006, -fin, fin - mix(0.15, 0.062, clamp((y - 0.03) / 0.165)), 0.02 - y, y - 0.195) * 0.6, 'fin'],
    [Math.max(Math.hypot(y + 0.052, w - 0.155) - 0.027 * (1 - 0.45 * clamp((pod - 0.02) / 0.06)), Math.abs(pod) - 0.065) * 0.8, 'pod'],
  ]);
}
function airliner() {
  const {nose, length, climb, trail} = SCENE.plane;
  const [run, rise] = [Math.cos(climb * RAD), Math.sin(climb * RAD)];
  const body = view(jet, ([x, y], n, part, {lit, up}) => {
    let paint = {body: [247, 249, 252], wing: [212, 220, 230], fin: [58, 92, 150], pod: x < -0.143 ? [46, 56, 74] : [200, 208, 218]}[part];
    if (part === 'body' && y < -0.024) paint = [196, 206, 218];
    if (part === 'body' && Math.abs(y - 0.013) < 0.008 && Math.abs(x + 0.07) < 0.33) paint = [112, 132, 164];
    if (part === 'body' && x > -0.472 && x < -0.436 && y > 0.004) paint = [44, 56, 78];
    const sky = mix3([0.5, 0.58, 0.68], [0.62, 0.7, 0.8], up(n));
    return paint.map((c, i) => c * (sky[i] + [0.56, 0.52, 0.45][i] * lit(n)));
  }, {at: [nose[0] + (length / 2) * run, nose[1] + (length / 2) * rise], size: length, yaw: 4, above: 15, tip: climb + 1, light: [0.75, 0.5, 0.42]});
  const height = Math.ceil(16 + (length + trail) * rise);
  return paint(picture(nose[0] - 2, nose[1] - 7, length + trail + 2, height, 4 * FINE), (x, y) => {
    // Air stands between it and us: a little of the sky comes through.
    const plane = body(x, y);
    if (plane) return [...plane.slice(0, 3), 0.9];
    // Two trails begin well behind the engines, melt into one, spread, and
    // are pulled about by the wind before they are gone.
    const [dx, dy] = [x - nose[0], y - nose[1]];
    const back = dx * run + dy * rise - length * 1.12;
    if (back <= 0) return null;
    const age = back / (trail - length * 0.2);
    const off = dy * run - dx * rise - 0.4 - 2.6 * age * (fbm(back * 0.9, 40, 24, 91, 2) - 0.5);
    const stream = (side) => Math.exp(-(((off - side * 1.15 * (1 - sstep(0, 0.45, age))) / (0.42 + 1.5 * age)) ** 2));
    const thin = 0.62 + 0.76 * (fbm(back * 2.2, off * 3 + 60, 40, 93, 2) - 0.5) * (0.4 + age);
    const alpha = 0.74 * Math.max(stream(-1), stream(1)) * thin * sstep(0, 5, back) * clamp(1 - age) ** 1.25;
    return alpha > 0.006 ? [255, 253, 248, alpha] : null;
  });
}

// A satellite with two wings of two panels, its body one wide: gold foil,
// a deck of instruments, and a dish turned to the Earth.
const PITCH = 28 * RAD; // the wings are turned on their boom to face the sun
const DISH = unit([-0.42, -0.78, 0.46]);
function probe([x, y, z]) {
  const a = Math.abs(x);
  const [v, w] = [y * Math.cos(PITCH) - z * Math.sin(PITCH), y * Math.sin(PITCH) + z * Math.cos(PITCH)];
  const d = [x + 0.12, y + 0.72, z - 0.28];
  const deep = dot(d, DISH);
  const round = Math.hypot(...along(d, DISH, -deep));
  return nearest([
    [brick(x, y, z, 0.46, 0.6, 0.46) - 0.02, 'foil'],
    [brick(x, y - 0.68, z, 0.3, 0.09, 0.3) - 0.01, 'deck'],
    [Math.max(Math.hypot(y, z) - 0.05, a - 0.95), 'deck'],
    [brick(a - 0.86, v, w, 0.03, 0.34, 0.03), 'deck'],
    ...[1.42, 2.5].map((middle) => [brick(a - middle, v, w, 0.51, 0.62, 0.025), 'cells']),
    [Math.max(Math.abs(deep - 0.62 * round * round) - 0.03, round - 0.56) * 0.6, 'dish'],
    [Math.max(round - 0.035, Math.abs(deep - 0.26) - 0.28), 'deck'],
    [Math.max(Math.hypot(x - 0.2, z + 0.1) - 0.025, Math.abs(y - 1) - 0.28), 'deck'],
  ]);
}
function satellite() {
  const {at, span} = SCENE.satellite;
  // Crumpled foil: every crease faces its own way.
  const crease = (p, seed) => {
    const [x, y, z] = p.map((c) => c * 9 + 40);
    const [i, j, k] = [x, y, z].map(Math.floor);
    const [u, v, w] = [x - i, y - j, z - k].map((t) => t * t * (3 - 2 * t));
    const layer = (n) => mix(mix(hash(i, j, n), hash(i + 1, j, n), u), mix(hash(i, j + 1, n), hash(i + 1, j + 1, n), u), v);
    return 0.8 * (mix(layer(k + seed), layer(k + 1 + seed), w) - 0.5);
  };
  const body = view(probe, (p, face, part, {lit, gleam, up}) => {
    const n = part === 'foil' ? unit(face.map((c, i) => c + crease(p, 100 * i))) : face;
    let [paint, shine, tight] = {foil: [[236, 172, 70], 0.62, 9], deck: [[190, 196, 210], 0.2, 12], dish: [[238, 240, 246], 0.1, 12], cells: [[62, 98, 204], 0.7, 18]}[part];
    if (part === 'cells') {
      const [u, v] = [(Math.abs(p[0]) - 0.91) % 1.08, p[1] * Math.cos(PITCH) - p[2] * Math.sin(PITCH)];
      if (u < 0.05 || u > 0.97 || Math.abs(v) > 0.57) paint = [236, 242, 252];
      else if (Math.abs(u - 0.51) < 0.03 || Math.abs(v) < 0.03) paint = [112, 146, 228];
    }
    const earth = 1 - up(n);
    return paint.map((c, i) => c * ([0.24, 0.27, 0.36][i] + [0.1, 0.16, 0.26][i] * earth + lit(n)) + [204, 198, 184][i] * shine * gleam(n) ** tight);
  }, {at, size: span / 5.6, yaw: -24, above: -16, tip: -8, light: [0.75, 0.42, 0.5]});
  return paint(picture(at[0] - 18, at[1] - 11, 36, 22, 4 * FINE), body);
}

// ----------------------------------------------------------------- one hour
function hour(tone, night) {
  const back = picture(0, 0, W, H);
  let twinklers = [];
  if (night) {
    const {plough, wavering} = stars(back);
    twinklers = [plough[6], plough[2], plough[0], ...wavering].map(([x, y]) => [x, y]);
  }
  const cirrus = SCENE.cirrus.map(([a, b, c, width, strength]) => [a, b, c, width, strength * (tone.cirrusGain ?? 1)]);
  over(back, strokes(picture(0, 0, W, 40), cirrus, tone.cirrus, 11));
  over(back, ripples(picture(84, 0, 166, 20), SCENE.ripples, tone.cirrus, tone.rippleGain ?? 1, 13));
  over(back, range(picture(0, 54, W, 26), RANGE.far, tone.range.far));
  over(back, range(picture(0, 60, W, 20), RANGE.near, tone.range.near));
  over(back, observatory(picture(DOME.x - 14, 54, 30, 16), tone, night));
  over(back, night ? moon(picture(236, 8, 52, 66)) : sun(picture(190, 0, 98, 80)));

  const far = cloud(picture(0, 60, W, 20), grow(SCENE.far, 5, {density: 0.7}), 21, tone, {
    tile: true, stretch: 2.2, squash: 1.5, wander: 1.6, side: [1, -0.5], base: 83, edge: 1.1, softEdge: 2.4, fray: 1.1, frayFrom: 75,
    haze: night ? 0.22 : 0.34, alpha: night ? 0.9 : 0.56, shadeAlpha: 0.8, sheen: night ? 1 : 0.4, warm: 0.3,
  });
  const mid = cloud(picture(0, 8, W, 58), grow(SCENE.mid, 6, {generations: 1, density: 0.9}), 71, tone, {
    tile: true, stretch: 2.2, squash: 2.6, wander: 1.6, side: [1, -0.4], base: 120, edge: 0.9, softEdge: 0.9, fray: 0, frayFrom: 200,
    haze: night ? 0.4 : 0.42, alpha: night ? 0.4 : 0.19, shadeAlpha: 0.6, sheen: 0.7,
  });
  const body = {base: 88, edge: 0.55, softEdge: 2.2, fray: 1.5, frayFrom: 72, haze: 0, alpha: 1, shadeAlpha: 0.92, warm: 0.3};
  const towerBlobs = grow(SCENE.tower, 3);
  const tower = cloud(picture(228, 28, 60, 52), towerBlobs, 31, tone, body);
  const light = cloud(picture(228, 28, 60, 52), towerBlobs, 31, tone, {...body, part: 'light'});
  const mass = cloud(picture(0, 40, 104, 40), grow(SCENE.mass, 8, {generations: 1, density: 0.32}), 41, tone, {
    ...body, base: 84, wander: 2.4, edge: 0.9, softEdge: 3, fray: 2, frayFrom: 74, haze: night ? 0.08 : 0.14, lift: night ? -0.06 : 0, shadeAlpha: 0.9, sheen: night ? 0.9 : 0.6,
  });
  const near = cloud(picture(0, 70, W, 10), grow(SCENE.near, 9, {density: 0.6}), 51, tone, {
    tile: true, stretch: 1.8, wander: 2, side: [1, -0.6], base: 90, edge: 1.2, softEdge: 2.4, fray: 1.2, frayFrom: 76,
    haze: night ? 0.04 : 0.08, lift: -0.06, alpha: 0.95, shadeAlpha: 0.9, warm: 0.2,
  });
  // The leading cloud passes across the shoulder below the light, with
  // enough empty space on each edge that it can drift as its own cutout.
  const tuft = cloud(picture(230, 43, 54, 22), grow([
    [244, 56, 2.4], [250, 55, 4.3], [257, 54, 6.2],
    [264, 55, 4.7], [270, 56, 2.8], [274, 56, 1.4],
  ], 12, {density: 0.6, generations: 1}), 53, tone, {
    ...body, base: 63, stretch: 1.35, squash: 2.4, wander: 1.6,
    fray: 0.7, frayFrom: 54, softEdge: 1.5, sheen: 0.55,
  });
  const veil = wisp(picture(0, 0, 56, 14), tone.veil, 61);
  const craft = night ? satellite() : airliner();
  return {back, mid, far, tower, light, mass, near, tuft, veil, craft, twinklers};
}

// ---------------------------------------------------------- the card's sky
// As src/decorations/sky.tsx builds it from the preset's two colours: only
// for the preview pictures.
const srgb = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const unsrgb = (v) => 255 * clamp(v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
function oklch(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => srgb(parseInt(hex.slice(i, i + 2), 16) / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const [a, bb] = [1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(a, bb), Math.atan2(bb, a)];
}
function rgb([L, C, h]) {
  const [a, b] = [C * Math.cos(h), C * Math.sin(h)];
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    unsrgb(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    unsrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    unsrgb(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
}
/** The sky's stops, shared with sky.tsx: [percent, lightness factor]. */
export const DAY_STOPS = [[0, 0.87], [30, 0.94], [55, 1.02], [72, 1.08], [86, 1.16], [100, 1.30]];
export const NIGHT_STOPS = [[0, 0.56], [35, 0.76], [70, 0.96], [100, 1.26]];
function sky(tone, night) {
  const [L, C, h] = oklch(night ? tone.sky[1] : tone.sky[0]);
  const stops = (night ? NIGHT_STOPS : DAY_STOPS).map(([at, k]) => [
    at / 100,
    rgb(night ? [L * k, C + 0.06, h - (14 * Math.PI) / 180] : [L * k, C * 1.32, h]),
  ]);
  return paint(picture(0, 0, W, H), (x, y) => [...ramp(stops, y / H), 1]);
}

// -------------------------------------------------------------------- main
const preview = process.argv.includes('--preview');
const hours = {day: hour(DAY, false), night: hour(NIGHT, true)};
for (const [name, art] of Object.entries(hours)) {
  const tone = name === 'day' ? DAY : NIGHT;
  const full = sky(tone, name === 'night');
  const veil = {...art.veil, x0: SCENE.light[0] - 28, y0: SCENE.light[1] - 7};
  for (const layer of [art.back, art.mid, art.far, veil, art.mass, art.tower, art.light, art.tuft, art.near]) over(full, layer);
  writeFileSync(join(here, `preview_${name}.png`), png(pixels(full, 4)));
}
if (!preview) {
  mkdirSync(join(here, 'layers'), {recursive: true});
  const lines = [];
  let bytes = 0;
  for (const [name, art] of Object.entries(hours)) {
    for (const part of ['back', 'mid', 'far', 'tower', 'light', 'mass', 'near', 'tuft', 'veil', 'craft']) {
      const pic = art[part];
      const file = join(here, 'layers', `${name}_${part}`);
      writeFileSync(`${file}.png`, png(pixels(pic, part === 'craft' ? FINE : SOFT.includes(part) ? 1 : OUT)));
      execFileSync('magick', [`${file}.png`, '-quality', '86', '-define', 'webp:method=6', '-define', 'webp:alpha-quality=100', `${file}.webp`]);
      const data = readFileSync(`${file}.webp`);
      bytes += data.length;
      lines.push(`  ${name}${part[0].toUpperCase()}${part.slice(1)}: {x: ${pic.x0}, y: ${pic.y0}, width: ${pic.w}, height: ${pic.h}, url: 'data:image/webp;base64,${data.toString('base64')}'},`);
    }
  }
  const twinklers = hours.night.twinklers.map(([x, y]) => `[${x.toFixed(1)}, ${y.toFixed(1)}]`).join(', ');
  writeFileSync(
    join(here, '../../src/decorations/sky_art.ts'),
    `/**
 * @fileoverview The painted artwork of Sky Day and Sky Night. Written by
 * art/sky/paint.mjs: edit the scene there and run it again rather than this
 * file.
 */

/** A picture and where it lies in the scene's 288x80 px. */
export interface SkyPicture {
  x: number;
  y: number;
  width: number;
  height: number;
  url: string;
}

/** Where the sun or moon stands in the scene. */
export const SKY_LIGHT = {x: ${SCENE.light[0]}, y: ${SCENE.light[1]}};
/** The Plough's stars that twinkle: x, y. */
export const SKY_TWINKLERS: Array<[number, number]> = [${twinklers}];
/** How far the airliner's picture climbs for each px it goes left. */
export const SKY_CLIMB = ${Math.tan(SCENE.plane.climb * RAD).toFixed(4)};
/** The air over the cloud sea, a color for each hour. */
export const SKY_MIST = {day: '${DAY.mist}', night: '${NIGHT.mist}'};
/** The sky's stops as [percent, lightness factor] of the card's own color. */
export const SKY_DAY_STOPS = ${JSON.stringify(DAY_STOPS)};
export const SKY_NIGHT_STOPS = ${JSON.stringify(NIGHT_STOPS)};

/** Every layer of both hours. */
export const SKY_ART: Record<string, SkyPicture> = {
${lines.join('\n')}
};
`,
  );
  console.log(`sky_art.ts: ${(bytes / 1024).toFixed(1)} KB of pictures`);
}
