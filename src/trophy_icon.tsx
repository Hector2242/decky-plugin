/**
 * @fileoverview The trophy a toast's icon turns into: a cup painted in its
 * tier's light, base and dark tones, or for platinum a jewelled chalice in its
 * own platinum.
 */

import {sheetSteps} from './motion';
import {FX_COLUMNS, FX_FRAME, FX_ROWS, FX_SHEET, FX_TAGS} from './platinum_fx';
import type {TrophyTier} from './settings';

/** Light, base and dark tone of each tier's metal. */
export const TIER_SHADES: Record<TrophyTier, [string, string, string]> = {
  bronze: ['#f2b47a', '#cd7f32', '#7a4519'],
  silver: ['#ffffff', '#c0c0c0', '#6f7680'],
  gold: ['#fff4b0', '#ffd700', '#a87b00'],
  platinum: ['#ffffff', '#e5e4e2', '#7c8ea6'],
};

/**
 * Paints the cup's parts from the --ac-tier tokens and lays out its sparkle
 * over a cup drawn at 70% of its box.
 */
export const TROPHY_PAINT_CSS = `
    .ac-t-base { fill: var(--ac-tier); }
    .ac-t-light { fill: var(--ac-tier-light); }
    .ac-t-dark { fill: var(--ac-tier-dark); }
    .ac-t-shade { fill: var(--ac-tier-dark); opacity: 0.35; }
    .ac-t-handle, .ac-t-shine { fill: none; stroke-linecap: round; }
    .ac-t-handle { stroke: var(--ac-tier-dark); stroke-width: 4.5; }
    .ac-t-shine { stroke: var(--ac-tier-light); stroke-width: 2.4; opacity: 0.85; }
    .ac-t-star { stroke: var(--ac-tier-dark); stroke-width: 0.8; }
    /* The sparkle is its own layer over the cup, scaled about its centre. */
    .ac-glint {
      position: absolute;
      width: 70%;
      height: 70%;
      fill: #fff;
      transform-origin: 79.7% 10.9%;
    }
    .ac-trophy .ac-glint svg { width: 100%; height: 100%; }`;

/** The chalice's box against the icon it sits in. */
export const CHALICE_SEAT = 0.78;
/** The chalice size the effect frames are drawn for, in px. */
export const CHALICE_FX_BOX = 84;
/** How far down the chalice's box its big diamond sits (0-1): where the eye lands. */
export const CHALICE_GEM_Y = 0.28;
// The effect frames are drawn at twice the size they show at: the glint's
// window against the chalice's box.
const GLINT_BOX = (FX_FRAME / 2 / CHALICE_FX_BOX) * 100;

/**
 * The chalice's platinum (eight cool tones and thin steel keylines, one light
 * from the top left), its diamonds' five facet tones, and the windows onto
 * the effect sheet: a strip of frames behind each window, moved a whole frame
 * at a time.
 */
export const CHALICE_CSS = `
    .ac-chalice {
      position: relative;
      flex: none;
      width: ${CHALICE_SEAT * 100}%;
      height: ${CHALICE_SEAT * 100}%;
    }
    .ac-chalice svg { display: block; width: 100%; height: 100%; overflow: visible; }
    .ac-c-rim { fill: #e6ebf0; stroke: #151b23; stroke-width: 2; stroke-linejoin: round; }
    .ac-c-line { fill: #222a34; }
    .ac-c-dark { fill: #3a4553; }
    .ac-c-deep { fill: #323c49; }
    .ac-c-shade { fill: #717d8c; }
    .ac-c-mid { fill: #a9b3bf; }
    .ac-c-light { fill: #e6ebf0; }
    .ac-c-hi { fill: #f8fafc; }
    .ac-c-spec, .ac-d-1 { fill: #fff; }
    .ac-c-seam { fill: none; stroke: #2c3540; stroke-width: 0.6; stroke-linejoin: round; stroke-linecap: round; }
    .ac-c-edge { fill: none; stroke: #fff; stroke-width: 1.1; stroke-linecap: round; }
    .ac-d-2 { fill: #eef3f8; }
    .ac-d-3 { fill: #9daab9; }
    .ac-d-4 { fill: #4a5868; }
    .ac-d-5 { fill: #222b36; }
    .ac-d-cut { fill: none; stroke: #1c242d; stroke-width: 0.2; stroke-linejoin: round; opacity: 0.85; }
    .ac-stones { position: absolute; inset: 0; }
    .ac-sprite { position: absolute; overflow: hidden; pointer-events: none; }
    .ac-sprite b { display: block; width: ${FX_COLUMNS * 100}%; height: ${FX_ROWS * 100}%; }
    .ac-twinkle {
      left: ${(50 - GLINT_BOX / 2).toFixed(2)}%;
      top: ${(CHALICE_GEM_Y * 100 - GLINT_BOX / 2).toFixed(2)}%;
      width: ${GLINT_BOX.toFixed(2)}%;
      height: ${GLINT_BOX.toFixed(2)}%;
    }`;

// One glint on the diamond, then a long rest.
const TWINKLE = sheetSteps(
  'ac-fx-twinkle',
  FX_COLUMNS,
  FX_ROWS,
  FX_TAGS.twinkle,
  3200,
);

/**
 * The effect sheet and the diamond's glint; full motion only, so the sheet is
 * not decoded for a toast that never moves it.
 */
export const CHALICE_GLINT_CSS = `
    .ac-sprite b { background: url("${FX_SHEET}") 0 0 / 100% 100% no-repeat; }
    .ac-twinkle b { animation: ac-fx-twinkle ${TWINKLE.ms}ms step-end 1800ms infinite; }
    ${TWINKLE.keyframes}`;

/** The cup's sparkle twinkling; full motion only. */
export const GLINT_CSS = `
    .ac-glint { animation: ac-glint 2.4s ease-in-out infinite; }
    @keyframes ac-glint {
      0%, 100% { opacity: 0.35; scale: 0.5; }
      50% { opacity: 1; scale: 1; }
    }`;

const STAR =
  'M32 15.3L33.53 19.4L37.9 19.58L34.47 22.3L35.64 26.52L32 24.1L28.36 26.52L29.53 22.3L26.1 19.58L30.47 19.4Z';
const GLINT = 'M51 1L52.3 5.7L57 7L52.3 8.3L51 13L49.7 8.3L45 7L49.7 5.7Z';

const CUP = (
  <>
    <path
      className="ac-t-handle"
      d="M19 14H11V18C11 25 15 30 21 31M45 14H53V18C53 25 49 30 43 31"
    />
    <path
      className="ac-t-base"
      d="M17 9H47V20C47 31 40.5 38 32 38C23.5 38 17 31 17 20Z"
    />
    <path className="ac-t-shade" d="M32 9H47V20C47 31 40.5 38 32 38Z" />
    <path className="ac-t-shine" d="M22.5 13V20C22.5 26 25 30.5 28 32.5" />
    <rect
      className="ac-t-light"
      x="15"
      y="7"
      width="34"
      height="3.5"
      rx="1.75"
    />
    <path className="ac-t-light ac-t-star" d={STAR} />
    <path className="ac-t-dark" d="M29 38H35L34 44H30Z" />
    <rect className="ac-t-base" x="24" y="44" width="16" height="4" rx="1" />
    <rect className="ac-t-dark" x="20" y="48" width="24" height="8" rx="2" />
    <rect
      className="ac-t-light"
      x="27"
      y="50.5"
      width="10"
      height="3"
      rx="0.8"
    />
  </>
);

/**
 * The chalice's silhouette, traced over the user's photo: a crown of five
 * rounded lobes (crest, two petals, two horns), a collar, a knotted stem and a
 * stepped plinth, as one closed path.
 */
export const CHALICE_OUTLINE =
  'M32 2.8C33.4 2.8 34.3 4 35.2 5.3C35.8 6.2 36.3 6.9 36.9 6.9C37.7 6.9 39.3 4.9 40.9 3.9C41.9 3.2 43 3.1 43.8 3.8C44.8 4.7 45.7 6.5 46.6 6.9C47.5 7.3 48.2 5.6 49.2 4.2C49.9 3.2 50.9 2.6 51.5 3C52.2 3.5 52.3 5.8 52.1 8C51.9 10.6 51 12.9 50.5 15.3C50 17.9 48.8 20.4 46.4 22.5C44.3 24.3 42 25.4 39.9 26C40.6 26.4 40.6 28.4 39.7 28.8L35.5 28.8C35 30.2 34.9 31.9 35.2 33.5L35.9 33.5Q36.4 33.5 36.4 34L36.4 35.2Q36.4 35.7 35.9 35.7L35.3 35.7C35.6 37.2 36.9 38.2 38.1 39.4C39.1 40.4 39.3 41.7 39.3 42.7C39.3 43.8 39 44.7 38.4 45.4C39.1 46.8 40.8 47.7 44.6 48.3L44.6 50.8L45.6 50.8L45.6 56.3L46.2 56.3Q47.3 56.3 47.3 57.4L47.3 58.7Q47.3 59.8 46.2 59.8L32 59.8L17.8 59.8Q16.7 59.8 16.7 58.7L16.7 57.4Q16.7 56.3 17.8 56.3L18.4 56.3L18.4 50.8L19.4 50.8L19.4 48.3C23.2 47.7 24.9 46.8 25.6 45.4C25 44.7 24.7 43.8 24.7 42.7C24.7 41.7 24.9 40.4 25.9 39.4C27.1 38.2 28.4 37.2 28.7 35.7L28.1 35.7Q27.6 35.7 27.6 35.2L27.6 34Q27.6 33.5 28.1 33.5L28.8 33.5C29.1 31.9 29 30.2 28.5 28.8L24.3 28.8C23.4 28.4 23.4 26.4 24.1 26C22 25.4 19.7 24.3 17.6 22.5C15.2 20.4 14 17.9 13.5 15.3C13 12.9 12.1 10.6 11.9 8C11.7 5.8 11.8 3.5 12.5 3C13.1 2.6 14.1 3.2 14.8 4.2C15.8 5.6 16.5 7.3 17.4 6.9C18.3 6.5 19.2 4.7 20.2 3.8C21 3.1 22.1 3.2 23.1 3.9C24.7 4.9 26.3 6.9 27.1 6.9C27.7 6.9 28.2 6.2 28.8 5.3C29.7 4 30.6 2.8 32 2.8Z';

// The chalice inside its silhouette, lit from the top left: a bright front
// plate over a lit and a shaded wing, each with a darker reflection low on the
// bowl, a bright horn crescent up each petal with no outline (the photo's
// crescent plates; outlined, or over a dark pair, they read as brows), and three cut
// diamonds in profile (table, zigzag crown, girdle, pavilion to a culet) on
// dark seats: the big one in a bezel on the plate, the crest's above it and
// one on the plinth's plaque.
const CHALICE = (
  <>
    <path className="ac-c-rim" d={CHALICE_OUTLINE} />
    <path
      className="ac-c-light"
      d="M32 2.8C30.6 2.8 29.7 4 28.8 5.3C28.2 6.2 27.7 6.9 27.1 6.9C26.3 6.9 24.7 4.9 23.1 3.9C22.1 3.2 21 3.1 20.2 3.8C19.2 4.7 18.3 6.5 17.4 6.9C16.5 7.3 15.8 5.6 14.8 4.2C14.1 3.2 13.1 2.6 12.5 3C11.8 3.5 11.7 5.8 11.9 8C12.1 10.6 13 12.9 13.5 15.3C14 17.9 15.2 20.4 17.6 22.5C19.7 24.3 22 25.4 24.1 26L32 26.4Z"
    />
    <path
      className="ac-c-shade"
      d="M32 2.8C33.4 2.8 34.3 4 35.2 5.3C35.8 6.2 36.3 6.9 36.9 6.9C37.7 6.9 39.3 4.9 40.9 3.9C41.9 3.2 43 3.1 43.8 3.8C44.8 4.7 45.7 6.5 46.6 6.9C47.5 7.3 48.2 5.6 49.2 4.2C49.9 3.2 50.9 2.6 51.5 3C52.2 3.5 52.3 5.8 52.1 8C51.9 10.6 51 12.9 50.5 15.3C50 17.9 48.8 20.4 46.4 22.5C44.3 24.3 42 25.4 39.9 26L32 26.4Z"
    />
    <path
      className="ac-c-hi"
      d="M32 2.8C30.6 2.8 29.7 4 28.8 5.3C28.2 6.2 27.7 6.9 27.1 6.9C26.3 6.9 24.7 4.9 23.1 3.9C22.1 3.2 21 3.1 20.2 3.8C19.2 4.7 18.3 6.5 17.4 6.9C17.1 9.6 17.5 12.2 18.8 14.6C20.4 17.6 23 21.6 26 24.2C27.8 25.5 30 26.2 32 26.4Z"
    />
    <path
      className="ac-c-mid"
      d="M32 2.8C33.4 2.8 34.3 4 35.2 5.3C35.8 6.2 36.3 6.9 36.9 6.9C37.7 6.9 39.3 4.9 40.9 3.9C41.9 3.2 43 3.1 43.8 3.8C44.8 4.7 45.7 6.5 46.6 6.9C46.9 9.6 46.5 12.2 45.2 14.6C43.6 17.6 41 21.6 38 24.2C36.2 25.5 34 26.2 32 26.4ZM18.4 13.8C19.8 16.9 22.6 21.3 25.8 24.1L24.1 25.7C20.5 24.5 17.3 21.5 15.7 17.5C15.2 16.1 15.5 14.5 16.5 13.5Z"
    />
    <path
      className="ac-c-deep"
      d="M45.6 13.8C44.2 16.9 41.4 21.3 38.2 24.1L39.9 25.7C43.5 24.5 46.7 21.5 48.3 17.5C48.8 16.1 48.5 14.5 47.5 13.5Z"
    />
    <path
      className="ac-c-spec"
      d="M12.7 4.6C12.3 7.2 12.8 10.2 13.7 13C14.3 15.2 15 17.2 16.3 19.3C16.1 17 15.8 14.9 15.3 12.7C14.7 10 14.4 7.6 14.3 5.6Z"
    />
    <path
      className="ac-c-light"
      d="M51.3 4.6C51.7 7.2 51.2 10.2 50.3 13C49.7 15.2 49 17.2 47.7 19.3C48.3 17 48.7 14.9 49.3 12.7C50 10 50.5 7.4 50.4 5.2ZM19.1 15.2C20.6 18 23 21.6 26 24.2C27.8 25.5 30 26.2 32 26.4L32 24.6C28.4 24 23.4 20.6 19.1 15.2Z"
    />
    <path
      className="ac-c-shade"
      d="M44.9 15.2C43.4 18 41 21.6 38 24.2C36.2 25.5 34 26.2 32 26.4L32 24.6C35.6 24 40.6 20.6 44.9 15.2Z"
    />
    <path
      className="ac-c-seam"
      d="M46.6 6.9C46.9 9.6 46.5 12.2 45.2 14.6C43.6 17.6 41 21.6 38 24.2C36.2 25.5 34 26.2 32 26.4M17.4 6.9C17.1 9.6 17.5 12.2 18.8 14.6C20.4 17.6 23 21.6 26 24.2C27.8 25.5 30 26.2 32 26.4"
    />
    <path
      className="ac-c-edge"
      d="M18.6 8.2C18.4 10.2 18.9 12.4 19.9 14.6C21.4 17.5 23.6 20.8 26.2 23.4M22.3 16.4C23 18.4 24.3 20.4 26 22"
    />
    <path
      className="ac-c-light"
      d="M26.4 14.2C23.6 13 21.1 9.6 20.3 5.2C19.4 5.6 18.8 6 18.8 6.4C18.7 10.6 21.8 14 25.6 15.2Z"
    />
    <path
      className="ac-c-spec"
      d="M26.4 14.2C23.6 13 21.1 9.6 20.3 5.2C21.8 8.2 24.4 10.9 28 12.4Z"
    />
    <path
      className="ac-c-hi"
      d="M37.6 14.2C40.4 13 42.9 9.6 43.7 5.2C42.2 8.2 39.6 10.9 36 12.4Z"
    />
    <path
      className="ac-c-hi"
      d="M24.3 25.8L39.7 25.8L40.4 27.3L39.7 28.8L24.3 28.8L23.6 27.3Z"
    />
    <path
      className="ac-c-mid"
      d="M35.6 25.8L39.7 25.8L40.4 27.3L39.7 28.8L35.6 28.8Z"
    />
    <path
      className="ac-c-light"
      d="M35.5 28.8C35 30.2 34.9 31.9 35.2 33.5L28.8 33.5C29.1 31.9 29 30.2 28.5 28.8Z"
    />
    <path
      className="ac-c-shade"
      d="M33.4 28.8L35.5 28.8C35 30.2 34.9 31.9 35.2 33.5L33.4 33.5Z"
    />
    <path
      className="ac-c-spec"
      d="M29.7 28.8L30.7 28.8L30.4 31.2L30.7 33.5L29.7 33.5L29.4 31.2Z"
    />
    <path className="ac-c-hi" d="M27.6 33.5L36.4 33.5L36.4 35.7L27.6 35.7Z" />
    <path className="ac-c-mid" d="M34 33.5L36.4 33.5L36.4 35.7L34 35.7Z" />
    <path className="ac-c-spec" d="M29.4 33.5L30.7 33.5L30.7 35.7L29.4 35.7Z" />
    <path
      className="ac-c-line"
      d="M28.75 32.9L35.25 32.9L35.2 33.5L28.8 33.5ZM28.7 35.7L35.3 35.7L35.45 36.3L28.55 36.3Z"
    />
    <path
      className="ac-c-light"
      d="M35.3 35.7C35.6 37.2 36.9 38.2 38.1 39.4C39.1 40.4 39.3 41.7 39.3 42.7C39.3 43.8 39 44.7 38.4 45.4L25.6 45.4C25 44.7 24.7 43.8 24.7 42.7C24.7 41.7 24.9 40.4 25.9 39.4C27.1 38.2 28.4 37.2 28.7 35.7Z"
    />
    <path
      className="ac-c-shade"
      d="M32 35.7L35.3 35.7C35.6 37.2 36.9 38.2 38.1 39.4C39.1 40.4 39.3 41.7 39.3 42.7C39.3 43.8 39 44.7 38.4 45.4L32 45.4Z"
    />
    <path
      className="ac-c-hi"
      d="M30.6 35.7L33.4 35.7L34.4 39.6L33.6 45.4L30.4 45.4L29.6 39.6Z"
    />
    <path
      className="ac-c-deep"
      d="M38.1 39.4C39.1 40.4 39.3 41.7 39.3 42.7C39.3 43.8 39 44.7 38.4 45.4L37.2 45.4C37.8 44.6 38.1 43.7 38.1 42.7C38.1 41.6 37.9 40.6 37.2 39.7Z"
    />
    <path
      className="ac-c-spec"
      d="M26.2 40.9C26.6 40 27.4 39.2 28.1 38.3L28.9 38.8C28.2 39.6 27.6 40.4 27.2 41.3C26.9 42 26.9 42.8 27 43.6L26 43.6C25.8 42.7 25.8 41.7 26.2 40.9Z"
    />
    <path
      className="ac-c-light"
      d="M38.4 45.4C39.1 46.8 40.8 47.7 44.6 48.3L19.4 48.3C23.2 47.7 24.9 46.8 25.6 45.4Z"
    />
    <path
      className="ac-c-shade"
      d="M34.6 45.4L38.4 45.4C39.1 46.8 40.8 47.7 44.6 48.3L37 48.3C36 47.4 35.1 46.5 34.6 45.4Z"
    />
    <path
      className="ac-c-line"
      d="M25.8 45.1L38.2 45.1L38.5 45.75L25.5 45.75Z"
    />
    <path className="ac-c-hi" d="M19.4 48.3L44.6 48.3L44.6 50.8L19.4 50.8Z" />
    <path className="ac-c-mid" d="M39.6 48.3L44.6 48.3L44.6 50.8L39.6 50.8Z" />
    <path
      className="ac-c-light"
      d="M18.4 50.8L45.6 50.8L45.6 56.3L18.4 56.3Z"
    />
    <path className="ac-c-hi" d="M18.4 50.8L21.4 50.8L21.4 56.3L18.4 56.3Z" />
    <path
      className="ac-c-shade"
      d="M42.6 50.8L45.6 50.8L45.6 56.3L42.6 56.3ZM27.48 51.2L36.52 51.2L37.6 52.28L37.6 55.12L36.52 56.2L27.48 56.2L26.4 55.12L26.4 52.28Z"
    />
    <path
      className="ac-c-mid"
      d="M27.6 51.5L36.4 51.5L37.3 52.4L37.3 55L36.4 55.9L27.6 55.9L26.7 55L26.7 52.4Z"
    />
    <path
      className="ac-c-shade"
      d="M32 56.3L46.2 56.3Q47.3 56.3 47.3 57.4L47.3 58.7Q47.3 59.8 46.2 59.8L32 59.8L17.8 59.8Q16.7 59.8 16.7 58.7L16.7 57.4Q16.7 56.3 17.8 56.3L32 56.3Z"
    />
    <path
      className="ac-c-deep"
      d="M41.6 56.3L46.2 56.3Q47.3 56.3 47.3 57.4L47.3 58.7Q47.3 59.8 46.2 59.8L41.6 59.8Z"
    />
    <path className="ac-c-hi" d="M17.4 56.3L41.6 56.3L41.6 57.3L17 57.3Z" />
    <path
      className="ac-c-seam"
      d="M24.3 25.8L39.7 25.8L40.4 27.3L39.7 28.8L24.3 28.8L23.6 27.3ZM27.6 33.5L36.4 33.5L36.4 35.7L27.6 35.7ZM25.6 27.3L38.4 27.3M28.6 34.6L35.6 34.6M19.4 48.3L44.6 48.3M18.4 50.8L45.6 50.8M16.9 56.3L47.1 56.3"
    />
    <path
      className="ac-c-line"
      d="M29.93 4.88L34.07 4.88L35.76 6.8L35.76 7.41L32 11.62L28.24 7.41L28.24 6.8ZM27.9 13.28L36.1 13.28L39.59 17.24L39.59 18.87L32 27.37L24.41 18.87L24.41 17.24ZM30.47 51.33L33.53 51.33L34.82 52.79L34.82 53.39L32 56.55L29.18 53.39L29.18 52.79Z"
    />
    <path
      className="ac-c-hi"
      d="M28.18 13.92L35.82 13.92L38.95 17.48L38.95 18.62L32 26.4L25.05 18.62L25.05 17.48Z"
    />
    <path
      className="ac-c-line"
      d="M28.43 14.47L35.58 14.47L38.4 17.68L38.4 18.42L32 25.58L25.6 18.42L25.6 17.68Z"
    />
    <path
      className="ac-d-1"
      d="M28.6 6.94L30.1 5.24L30.98 6.94ZM29.89 7.28L31.12 7.28L32 11.09ZM25.73 17.73L28.49 14.6L30.12 17.73ZM28.12 18.36L30.37 18.36L32 25.38ZM29.6 52.95L30.66 51.75L31.28 52.95ZM30.51 53.23L31.38 53.23L32 55.92Z"
    />
    <path
      className="ac-d-2"
      d="M30.98 6.94L32 5.24L33.02 6.94ZM28.6 6.94L35.4 6.94L35.4 7.28L28.6 7.28ZM28.6 7.28L29.89 7.28L32 11.09ZM32.14 7.28L33.02 7.28L32 11.09ZM30.12 17.73L32 14.6L33.88 17.73ZM25.73 17.73L38.27 17.73L38.27 18.36L25.73 18.36ZM25.73 18.36L28.12 18.36L32 25.38ZM32.25 18.36L33.88 18.36L32 25.38ZM31.28 52.95L32 51.75L32.72 52.95ZM29.6 52.95L34.4 52.95L34.4 53.23L29.6 53.23ZM29.6 53.23L30.51 53.23L32 55.92ZM32.1 53.23L32.72 53.23L32 55.92Z"
    />
    <path
      className="ac-d-3"
      d="M30.1 5.24L32 5.24L30.98 6.94ZM33.02 6.94L33.9 5.24L35.4 6.94ZM31.12 7.28L32.14 7.28L32 11.09ZM28.49 14.6L32 14.6L30.12 17.73ZM33.88 17.73L35.51 14.6L38.27 17.73ZM30.37 18.36L32.25 18.36L32 25.38ZM30.66 51.75L32 51.75L31.28 52.95ZM32.72 52.95L33.34 51.75L34.4 52.95ZM31.38 53.23L32.1 53.23L32 55.92Z"
    />
    <path
      className="ac-d-4"
      d="M32 5.24L33.9 5.24L33.02 6.94ZM33.02 7.28L34.18 7.28L32 11.09ZM32 14.6L35.51 14.6L33.88 17.73ZM33.88 18.36L36.02 18.36L32 25.38ZM32 51.75L33.34 51.75L32.72 52.95ZM32.72 53.23L33.54 53.23L32 55.92Z"
    />
    <path
      className="ac-d-5"
      d="M34.18 7.28L35.4 7.28L32 11.09ZM36.02 18.36L38.27 18.36L32 25.38ZM33.54 53.23L34.4 53.23L32 55.92Z"
    />
  </>
);

// The diamonds' facet lines, too fine for the icon's seat.
const CHALICE_CUTS = (
  <>
    <path
      className="ac-d-cut"
      d="M28.6 6.94L30.1 5.24L30.98 6.94L32 5.24L33.02 6.94L33.9 5.24L35.4 6.94M28.6 6.94L35.4 6.94M28.6 7.28L35.4 7.28M29.89 7.28L32 11.09M31.12 7.28L32 11.09M32.14 7.28L32 11.09M33.02 7.28L32 11.09M34.18 7.28L32 11.09M25.73 17.73L28.49 14.6L30.12 17.73L32 14.6L33.88 17.73L35.51 14.6L38.27 17.73M25.73 17.73L38.27 17.73M25.73 18.36L38.27 18.36M28.12 18.36L32 25.38M30.37 18.36L32 25.38M32.25 18.36L32 25.38M33.88 18.36L32 25.38M36.02 18.36L32 25.38M29.6 52.95L30.66 51.75L31.28 52.95L32 51.75L32.72 52.95L33.34 51.75L34.4 52.95M29.6 52.95L34.4 52.95M29.6 53.23L34.4 53.23M30.51 53.23L32 55.92M31.38 53.23L32 55.92M32.1 53.23L32 55.92M32.72 53.23L32 55.92M33.54 53.23L32 55.92"
    />
  </>
);

/**
 * A cup with a star, a plinth and a sparkle, colored by its tier via CSS, or
 * the platinum chalice with the glint on its big diamond; `hero` adds the
 * diamonds' facet lines, which are too fine for the icon's seat.
 */
export function TrophyIcon({
  chalice = false,
  hero = false,
}: {
  chalice?: boolean;
  hero?: boolean;
}) {
  if (chalice) {
    return (
      <span className="ac-chalice" aria-hidden="true">
        <svg viewBox="0 0 64 64">{CHALICE}</svg>
        {hero ? (
          <span className="ac-stones">
            <svg viewBox="0 0 64 64">{CHALICE_CUTS}</svg>
          </span>
        ) : null}
        <span className="ac-sprite ac-twinkle">
          <b />
        </span>
      </span>
    );
  }
  // The sparkle animates in a <span> of its own: Chrome runs that on the GPU,
  // while animating an <svg> or a shape inside one redoes the page every frame
  // (measured on the Deck: 3 vs 91 style updates a second).
  return (
    <>
      <svg viewBox="0 0 64 64" aria-hidden="true">
        {CUP}
      </svg>
      <span className="ac-glint" aria-hidden="true">
        <svg viewBox="0 0 64 64">
          <path d={GLINT} />
        </svg>
      </span>
    </>
  );
}
