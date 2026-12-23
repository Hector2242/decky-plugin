/**
 * @fileoverview Pixel Day: a breezy hillside and a windmill.
 */

import type {JSX} from 'react';

import {cycled, LOOP_CYCLES, type MotionParts} from '../motion';
import type {Theme} from './index';
import {BANDS, discSprite, flap, pixel} from './pixel_art';
import {landscape, tile} from './pixel_landscape';

// A hard 1px outline keeps text readable over white pixel clouds.
const TEXT = `
  .ac-bronze .ac-eyebrow, .ac-bronze .ac-pill, .ac-silver .ac-eyebrow, .ac-silver .ac-pill { color: var(--ac-tier-light); }
  .ac-title, .ac-desc, .ac-eyebrow, .ac-progress {
    text-shadow: 1px 0 0 #2b5f8f, -1px 0 0 #2b5f8f, 0 1px 0 #2b5f8f, 0 -1px 0 #2b5f8f;
  }`;

const SUN = discSprite(/* size= */ 9, {
  body: '#ffd84a',
  rim: '#f0a81c',
  rimFrom: 3.1,
  highlight: (x, y) => (x - 3) ** 2 + (y - 3) ** 2 < 2,
  highlightColor: '#fff2a6',
});

function rays(positions: Array<[number, number]>): string {
  return positions.map(([x, y]) => pixel(x, y, '#ffe27a')).join(', ');
}
const SUN_RAYS_A = rays([
  [4, -2],
  [4, 10],
  [-2, 4],
  [10, 4],
]);
const SUN_RAYS_B = rays([
  [0, 0],
  [8, 0],
  [0, 8],
  [8, 8],
]);

const CLOUD_BIG = [
  '.......WWWW...........',
  '.....WWWWWWWW.........',
  '....WWWWWWWWWW.WWWW...',
  '..WWWWWWWWWWWWWWWWWWW.',
  '.WWWWWWWWWWWWWWWWWWWWW',
  'WWWWWWWWWWWWWWWWWWWWWW',
  'SWWWWWWWWWWWWWWWWWWWWS',
  '.SSSSSSSSSSSSSSSSSSSS.',
];
const CLOUD_SMALL = [
  '....WWWW.....',
  '..WWWWWWWWW..',
  '.WWWWWWWWWWW.',
  'WWWWWWWWWWWWW',
  '.SSSSSSSSSSS.',
];
const CLOUD_FRONT = {W: '#ffffff', S: '#cfe6f7'};
const CLOUD_BACK = {W: '#dceefb', S: '#b9d8f0'};
// Tile the cloud banks once, then scroll each strip one tile at a time.
function clouds(
  palette: Record<string, string>,
  positions: number[],
  large: boolean,
): string {
  const rows = Array.from({length: 9}, () => Array<string>(146).fill('.'));
  positions.forEach((x, i) => {
    const shape = large && i !== 1 ? CLOUD_BIG : CLOUD_SMALL;
    shape.forEach((row, y) =>
      rows[9 - shape.length + y - (i % 2)].splice(x, row.length, ...row),
    );
  });
  return tile(
    rows.map((row) => row.join('')),
    palette,
  );
}
// Each tile keeps one wide gap. It lies over the share and the sun as the toast
// arrives and takes 12 s to pass, so no cloud goes behind the one or hides the
// other before then.
const FRONT_CLOUDS = clouds(CLOUD_FRONT, [36, 75, 102], true);
const BACK_CLOUDS = clouds(CLOUD_BACK, [15, 52, 84], false);

const MEADOW = landscape(
  {
    b: '#659ac4',
    t: '#429ca3',
    d: '#208173',
    m: '#5bb561',
    l: '#a4d952',
    y: '#e3ef81',
    w: '#fffdda',
    r: '#ff8774',
  },
  (x, h) => {
    const ridge = Math.round(
      6 + 2 * Math.cos(x * 0.13) + 1.4 * Math.sin(x * 0.22),
    );
    const grass = Math.round(
      3.2 + 1.3 * Math.cos((x - 6) * 0.13) + 0.7 * Math.cos((x - 8) * 0.215),
    );
    if (h > ridge && h > grass) return '.';
    if (h > grass) return h === ridge || h === ridge - 1 ? 'b' : 't';
    if (h === grass) return x % 6 === 0 ? 'y' : 'l';
    if (h === grass - 1 && (x % 11 === 0 || x % 17 === 2))
      return x % 2 ? 'r' : 'w';
    if (h >= grass - 1 || (h === grass - 2 && x % 3 === 0)) return 'm';
    return 'd';
  },
);

const MILL = tile(
  [
    '....r....',
    '...rrd...',
    '..rrrdd..',
    '.rrooddd.',
    '.bbbbbbb.',
    '..wwwws..',
    '..wwbws..',
    '..wwbws..',
    '.swwwwss.',
    '.wwwoows.',
    '.wwbbows.',
    '.wwbboss.',
  ],
  {
    r: '#ff6342',
    o: '#c56a42',
    d: '#a6383e',
    b: '#463346',
    w: '#fff1c4',
    s: '#e5b588',
  },
);

// Four identical sails. A quarter turn gives a seamless loop. Sample each
// pose on the same grid so diagonal blades keep their stair-step edges.
const SAIL_FRAMES = 10;
const TURN = cycled(
  Array.from({length: SAIL_FRAMES}, (_, i) => [
    (100 * i) / SAIL_FRAMES,
    `translate: ${-30 * i}px 0;`,
  ]),
);
function sails(): string {
  const rows = Array.from({length: 15}, (_, row) => {
    const y = row - 7;
    return Array.from({length: 15 * SAIL_FRAMES}, (_, col) => {
      const x = (col % 15) - 7;
      if (x * x + y * y <= 1) return x === 0 && y === 0 ? 'o' : 'b';
      const angle = ((Math.floor(col / 15) + 3) * Math.PI) / (2 * SAIL_FRAMES);
      const c = Math.cos(angle),
        s = Math.sin(angle);
      const u = x * c + y * s,
        v = y * c - x * s;
      const [length, side] =
        Math.abs(u) > Math.abs(v)
          ? [Math.abs(u), v * Math.sign(u)]
          : [Math.abs(v), -u * Math.sign(v)];
      if (length > 6.25) return '.';
      if (Math.abs(side) < 0.65) return 'b';
      if (length < 2.6 || Math.abs(side) > 1.6) return '.';
      return length > 5.4 ? 'r' : side < 0 ? 's' : 'w';
    }).join('');
  });
  return tile(rows, {
    o: '#ffb845',
    b: '#753f36',
    s: '#ffd893',
    w: '#fffde9',
    r: '#dd6043',
  });
}

// A bird's poses side by side, 7 art px each: wings up, level, down.
const BIRD = tile(
  [
    '.#...#...............', //
    '..#.#...##.##...###..',
    '...#......#....#...#.',
  ],
  {'#': '#163d68'},
);
const POSE = 14;
// Birds bound along: they climb while the wings beat, slowing toward the top,
// then sink and pick up speed on level wings. The bounds ride on one long rise
// out of the hills and a fall. Both loops share a delay, so they stay in step.
const BOUNDS = 6;
const BOUND_S = 3;
const BEATING = 0.45;
const FLY = [...Array(BOUNDS * 8 + 1).keys()]
  .map((k) => {
    const [way, u] = [k / (BOUNDS * 8), (k % 8) / 8];
    const sink =
      u < BEATING
        ? Math.cos((Math.PI * u) / BEATING)
        : -Math.cos((Math.PI * (u - BEATING)) / (1 - BEATING));
    const x = -330 * way - 3 * Math.sin(2 * Math.PI * u);
    const y = 21 + 8 * Math.cos(2.4 * Math.PI * way) + 3 * sink;
    return `${+(100 * way).toFixed(2)}% { translate: ${x.toFixed(1)}px ${y.toFixed(1)}px; }`;
  })
  .join('\n');
const BEATS = [...Array(12).keys()]
  .map((k) => [(k * 100 * BEATING) / 12, [0, 1, 2, 1][k % 4]])
  .concat([[100 * BEATING, 1]])
  .map(([at, pose]) => `${at}% { translate: ${-pose * POSE}px 0; }`)
  .join('\n');

function Layer(): JSX.Element {
  return (
    <>
      <span className="ac-px-spr ac-px-sun" />
      <span className="ac-px-spr ac-px-rays-a" />
      <span className="ac-px-spr ac-px-rays-b" />
      <span className="ac-px-clouds-back" />
      <span className="ac-px-clouds-front" />
      <span className="ac-px-bird">
        <span />
      </span>
      <span className="ac-px-bird ac-px-bird-late">
        <span />
      </span>
      <span className="ac-px-meadow" />
      <span className="ac-px-mill" />
      <span className="ac-px-rotor">
        <span />
      </span>
    </>
  );
}

function css(): MotionParts {
  return {
    always: `
      .ac-px-clouds-front, .ac-px-clouds-back {
        left: 0; height: 18px; width: calc(100% + 292px);
      }
      .ac-px-clouds-back { top: 18px; background: ${BACK_CLOUDS} right 0 / 292px 18px repeat-x; }
      .ac-px-clouds-front { top: 5px; background: ${FRONT_CLOUDS} right 0 / 292px 18px repeat-x; }
      .ac-px-meadow { inset: auto 0 0; height: 24px; background: ${MEADOW}; }
      .ac-px-mill { right: 6px; bottom: 4px; width: 18px; height: 24px; background: ${MILL}; }
      .ac-px-rotor { right: 0; bottom: 5px; width: 30px; height: 30px; overflow: hidden; }
      .ac-px-rotor span { width: ${30 * SAIL_FRAMES}px; height: 100%; background: ${sails()}; }
      .ac-px-bird {
        right: -14px;
        top: 0;
        width: ${POSE}px;
        height: 6px;
        overflow: hidden;
        translate: -86px 14px;
        --ac-px-bird: -2s;
      }
      .ac-px-bird span { width: ${3 * POSE}px; height: 100%; background: ${BIRD}; translate: -${POSE}px 0; }
      .ac-px-bird-late { right: -20px; top: 5px; translate: -70px 14px; --ac-px-bird: -1.4s; }
      .ac-px-sun, .ac-px-rays-a, .ac-px-rays-b { right: 40px; top: 25px; }
      .ac-compact :is(.ac-px-sun, .ac-px-rays-a, .ac-px-rays-b) { top: 23px; }
      .ac-compact :is(.ac-px-mill, .ac-px-rotor) { transform-origin: 50% bottom; scale: .8; }
      .ac-px-sun { box-shadow: ${SUN}; }
      .ac-px-rays-a {
        box-shadow: ${SUN_RAYS_A};
        animation: ${flap(1.2)};
      }
      .ac-px-rays-b {
        box-shadow: ${SUN_RAYS_B};
        animation: ${flap(1.2, '-0.6s')};
      }
      ${TEXT}`,
    full: `
      .ac-px-clouds-front { animation: ac-px-drift 42s linear infinite; }
      .ac-px-clouds-back { animation: ac-px-drift 76s linear infinite; }
      .ac-px-rotor span { animation: ac-px-turn ${LOOP_CYCLES}s step-end infinite; }
      @keyframes ac-px-turn {
        ${TURN}
      }
      .ac-px-bird { animation: ac-px-fly ${BOUNDS * BOUND_S}s linear var(--ac-px-bird) infinite; }
      @keyframes ac-px-fly {
        ${FLY}
      }
      .ac-px-bird span { animation: ac-px-beat ${BOUND_S}s step-end var(--ac-px-bird) infinite; }
      @keyframes ac-px-beat {
        ${BEATS}
      }`,
    reduced: `
      .ac-px-rays-a, .ac-px-rays-b { animation: none; }
      .ac-px-rays-b { opacity: 0; }`,
  };
}

/** Pixel Day theme. */
export const pixelDay: Theme = {
  Layer,
  css,
  background: BANDS,
  pixel: 'banded',
};
