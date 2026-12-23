/**
 * @fileoverview Pixel Night: a mountain lake, moonlit pines and a cabin at the water’s edge.
 */

import type {JSX} from 'react';

import type {MotionParts} from '../motion';
import type {Theme} from './index';
import {
  BANDS,
  blink,
  columnClip,
  looped,
  pixel,
  rowsSprite,
  twinkleStars,
} from './pixel_art';
import {landscape, tile} from './pixel_landscape';

const TEXT = `
  .ac-title, .ac-desc, .ac-progress {
    text-shadow: 0 1px 2px rgb(0 0 0 / 0.65);
  }`;

const MOON = tile(
  [
    '.....e......',
    '...ee.......',
    '..es........',
    '.ems........',
    '.ems........',
    'emms........',
    'emmms.......',
    '.emms.......',
    '.emmmss.....',
    '..emmmmsse..',
    '...eemmee...',
    '.....ee.....',
  ],
  {e: '#9aa3c7', s: '#c3cae8', m: '#eef1ff'},
);
// Its dark side shows faintly, in the lightest band of the sky, so the whole
// disc reads as standing behind the roof. This clips that color to the disc.
const MOON_DISC = columnClip(
  [5, 3, 2, 1, 1, 0, 0, 1, 1, 2, 3, 5].flatMap((top) =>
    Array<[number, number]>(2).fill([2 * top, 24 - 2 * top]),
  ),
);

const STAR_TONES = ['#ffffff', '#c9d3ff', '#8f9bd8', '#8f9bd8'];
// x, y, tone
const FAR_STAR_AT: Array<[number, number, number]> = [
  [0, 37, 0],
  [42, 9, 1],
  [106, 22, 2],
  [48, 31, 3],
  [110, 22, 0],
  [99, 26, 1],
  [119, 10, 2],
  [54, 29, 3],
  [101, 3, 0],
  [99, 19, 1],
  [134, 33, 2],
  [17, 21, 3],
  [134, 28, 0],
  [93, 24, 1],
  [133, 37, 2],
  [54, 14, 3],
  [122, 14, 0],
  [22, 12, 1],
  [62, 12, 2],
  [136, 23, 3],
  [106, 36, 0],
  [8, 11, 1],
  [81, 21, 2],
  [61, 8, 3],
  [132, 3, 0],
  [53, 14, 1],
];
const FAR_STARS = looped((dx) =>
  FAR_STAR_AT.map(([x, y, tone]) => pixel(x + dx, y, STAR_TONES[tone])),
);
const BLINK_STAR_AT: Array<[number, number]> = [
  [20, 30],
  [41, 6],
  [70, 24],
  [92, 38],
  [118, 2],
  [133, 30],
  [8, 14],
  [55, 40],
];
const BLINK_STARS = BLINK_STAR_AT.map(([x, y]) => pixel(x, y, '#ffffff')).join(
  ', ',
);
// The tail climbs one pixel for every two it runs back, the slope of its fall.
const SHOOTING_STAR = [
  '#ffffff',
  '#ffffff',
  '#e3e8ff',
  '#c9d3ff',
  '#a6b1e8',
  '#8f9bd8',
  '#717cba',
  '#4d568a',
]
  .flatMap((color, i) => [
    pixel(-2 * i, -i, color),
    pixel(-2 * i - 1, -i, color),
  ])
  .join(', ');
const TWINKLES = twinkleStars([
  [12, 8, 3.2, -1.1],
  [120, 4, 2.7, -0.3],
  [192, 34, 3.9, -2.4],
  [212, 8, 3.4, -1.7],
]);

// The far shoreline meets the water at the same height throughout the tile.
// A second, darker bank comes forward at the cabin.
const LAKE = landscape(
  {
    p: '#9eabdb',
    b: '#5065a6',
    d: '#354379',
    f: '#181f49',
    w: '#546fc0',
    s: '#344f95',
    t: '#222f64',
  },
  (x, h) => {
    if (h <= 4) {
      if (h === 4) return x % 19 < 8 || x % 11 < 4 ? 'w' : 's';
      if (h === 3) return x % 16 < 9 ? 's' : 't';
      return (x + h * 7) % 23 < 3 ? 's' : 't';
    }
    const forest =
      5 + Math.round((1 + Math.cos(x * 0.15)) * (x % 3 === 0 ? 1 : 0.5));
    if (h <= forest) return 'f';
    const peak = Math.max(
      12 - Math.abs(x - 27) * 0.78,
      9 - Math.abs(x - 32) * 0.65,
      10 - Math.abs(x - 80) * 0.5,
      12 - Math.abs(x - 118) * 0.56,
    );
    const ridge = Math.round(peak);
    if (h > ridge) return '.';
    if (h >= 10 && h >= ridge - (x % 3 === 0 ? 0 : 1)) return 'p';
    return (x > 27 && x < 38) || (x + 2 * h) % 23 < 9 ? 'd' : 'b';
  },
);

const CABIN = tile(
  [
    '......................',
    '......................',
    '..................hh..',
    '...p..............bb..',
    '..ptp........l....bb..',
    '...t........lrrbbbbbb.',
    '..ptp......lrrrdrrrrrb',
    '.ppttp...lrrdddddrrrrb',
    '..ptp...lbbbbbbbbbbbbl',
    '.ppttp...dwwdbbdwwdhb.',
    'ppptttp..dwwdbbdwwdhb.',
    '.ppttpp..dbbdwdbdddbb.',
    'tttttttppbbbbbbbbbbbbb',
    'ffffffffffffffffffffff',
  ],
  {
    p: '#3f6091',
    t: '#142046',
    l: '#c3cbfa',
    b: '#171936',
    r: '#5e3f63',
    d: '#82424d',
    w: '#ffcd66',
    h: '#754866',
    f: '#101934',
  },
);

// Lit panes and their broken reflections lie on the same 2px grid as the house.
const LIGHT = rowsSprite(['##....##', '##....##'], {'#': '#fff5ae'}).join(', ');
const RIPPLE = rowsSprite(
  [
    '..ccc....aobb..boo...',
    '....c.....ooo...ba..',
    '..cc....aabb..oob...',
    '.....c....aa....bo..',
  ],
  {a: '#9578ab', b: '#f4a454', o: '#ffdf88', c: '#afdcff'},
).join(', ');
const GLINTS = [
  [50, 1],
  [67, 5],
  [82, 1],
  [116, 4],
  [149, 2],
  [174, 5],
  [201, 1],
  [228, 4],
  [245, 2],
  [261, 5],
]
  .map(([x, y], i) => pixel(x, y, i % 3 ? '#708ed5' : '#bedcff', 1))
  .join(', ');
const SMOKE = rowsSprite(
  ['.xxx', '..xx', 'xx..', 'xx..'],
  {x: '#bec4f6'},
  {scale: 1},
).join(', ');

function Layer(): JSX.Element {
  return (
    <>
      <span className="ac-px-spr ac-px-far" />
      <span className="ac-px-spr ac-px-blink" />
      {TWINKLES.markup()}
      <span className="ac-px-spr ac-px-shoot" />
      <span className="ac-px-moon" />
      <span className="ac-px-lake" />
      <span className="ac-px-sheen" />
      <span className="ac-px-shore">
        <span className="ac-px-cabin" />
        <span className="ac-px-spr ac-px-lamp" />
        <span className="ac-px-spr ac-px-reflection" />
        <span className="ac-px-spr ac-px-smoke" />
        <span className="ac-px-spr ac-px-smoke ac-px-smoke-late" />
      </span>
    </>
  );
}

function css(): MotionParts {
  return {
    always: `
      .ac-compact .ac-px-moon { bottom: 14px; }
      .ac-px-far, .ac-px-blink { left: 0; top: 0; }
      .ac-px-far { box-shadow: ${FAR_STARS}; }
      .ac-px-blink {
        box-shadow: ${BLINK_STARS};
        animation: ${blink(2.8)};
      }
      ${TWINKLES.css}
      .ac-px-shoot {
        right: 52px;
        top: 30px;
        opacity: 0;
        box-shadow: ${SHOOTING_STAR};
      }
      .ac-px-moon {
        right: 10px;
        bottom: 16px;
        width: 24px;
        height: 24px;
        background: ${MOON}, var(--ac-px-b3);
        clip-path: ${MOON_DISC};
      }
      .ac-px-lake { inset: auto 0 0; height: 24px; background: ${LAKE}; }
      .ac-px-sheen { left: 0; bottom: 7px; width: 4px; height: 1px; box-shadow: ${GLINTS}; }
      .ac-px-shore { right: 3px; bottom: 0; }
      .ac-compact .ac-px-shore { bottom: -2px; }
      .ac-px-cabin { right: 0; bottom: 8px; width: 44px; height: 28px; background: ${CABIN}; }
      .ac-px-lamp { right: 24px; bottom: 18px; box-shadow: ${LIGHT}; }
      .ac-px-reflection { right: 44px; bottom: 8px; box-shadow: ${RIPPLE}; }
      .ac-px-smoke { right: 8px; bottom: 36px; box-shadow: ${SMOKE}; opacity: .6; }
      .ac-px-smoke-late { opacity: 0; }
      ${TEXT}`,
    full: `
      .ac-px-lamp { animation: ${blink(2.4)}; }
      .ac-px-reflection { animation: ac-px-lap 4s steps(3) infinite; }
      @keyframes ac-px-lap {
        0%,100% { translate: 0 0; opacity: .8; }
        23% { translate: -3px 0; opacity: .4; }
        53% { translate: 0 0; opacity: 1; }
        74% { translate: 3px 0; opacity: .6; }
      }
      .ac-px-sheen { animation: ac-px-sheen 4.5s steps(6) infinite; }
      @keyframes ac-px-sheen {
        0%,100% { translate: 3px 0; opacity: .35; }
        50% { translate: -9px 0; opacity: 1; }
      }
      .ac-px-smoke { animation: ac-px-puff 2.8s steps(5) infinite; }
      .ac-px-smoke-late { animation-delay: -1.4s; }
      @keyframes ac-px-puff {
        0% { translate: 0 0; opacity: .85; }
        50% { translate: -2px -5px; opacity: .55; }
        100% { translate: -9px -10px; opacity: 0; }
      }
      .ac-px-far { animation: ac-px-drift 90s steps(146, end) infinite; }
      .ac-px-shoot { animation: ac-px-shoot 6.5s linear 0.8s infinite; }
      @keyframes ac-px-shoot {
        0% { translate: -72px -36px; opacity: 1; }
        7% { opacity: 1; }
        11%, 100% { translate: 0 0; opacity: 0; }
      }`,
    reduced: `
      .ac-px-blink, .ac-px-tw, .ac-px-tw::before, .ac-px-tw::after { animation: none; }
      .ac-px-tw::before { opacity: 1; }`,
  };
}

/** Pixel Night theme. */
export const pixelNight: Theme = {
  Layer,
  css,
  background: BANDS,
  pixel: 'banded',
};
