/**
 * @fileoverview Entrance and exit animations. Springs use Motion's maths,
 * precomputed into CSS `linear()` easings.
 */

export {LOOP_CYCLES, cycled} from './animation_cycles';
import {
  FIREBALL_COLORS,
  fireballFrames,
  rowsSprite,
} from './decorations/pixel_art';
import {RELEASED_REVEALS} from './reveal_released';
import type {EntranceStyle, TrophyReveal} from './settings';

/**
 * CSS split by motion policy: `always` applies in every mode, `full` only when
 * animations are allowed, `reduced` only when Steam's Reduce Motion is on and
 * "Animate anyway" is off.
 */
export interface MotionParts {
  always: string;
  full: string;
  reduced: string;
}

/** One entrance style: its entrance and the exit that goes with it. */
export interface EntranceMotion {
  /** Animations on .ac-card. */
  card: string[];
  /** Keyframes and child rules for the entrance (live and preview). */
  enter: string;
  /** The root exit; it starts at --toast-duration and must stay within 460 ms. */
  exit: string;
  /** Extra root declarations the exit needs. */
  exitRoot?: string;
  /** Keyframes and child rules for the exit (live toasts only). */
  exitRules: string;
}

/** Motion's duration-based spring options. */
interface SpringOptions {
  /** Seconds until the spring visually arrives. */
  visualDuration: number;
  /** 0 never overshoots; higher values bounce more. */
  bounce: number;
}

interface SpringTiming {
  easing: string;
  durationMs: number;
}

const SPRING_SAMPLES = 48;

// Motion's duration-based spring (mass 1): visualDuration and bounce give
// stiffness and damping; the closed-form oscillator is sampled into linear()
// until its envelope settles.
function springEasing({visualDuration, bounce}: SpringOptions): SpringTiming {
  const omega = (2 * Math.PI) / (visualDuration * 1.2);
  const dampingRatio = Math.min(1, Math.max(0.05, 1 - bounce));
  const dampedOmega = omega * Math.sqrt(1 - dampingRatio * dampingRatio);
  const decay = dampingRatio * omega;
  const position = (t: number): number =>
    dampingRatio < 1
      ? 1 -
        Math.exp(-decay * t) *
          (Math.cos(dampedOmega * t) +
            (decay / dampedOmega) * Math.sin(dampedOmega * t))
      : 1 - Math.exp(-omega * t) * (1 + omega * t);
  const envelope = (t: number): number =>
    dampingRatio < 1
      ? Math.exp(-decay * t) * Math.hypot(1, decay / dampedOmega)
      : Math.exp(-omega * t) * (1 + omega * t);
  let settleTime = 0.05;
  while (envelope(settleTime) > 0.002 && settleTime < 4) {
    settleTime += 0.01;
  }
  const points: string[] = [];
  for (let i = 0; i < SPRING_SAMPLES; i++) {
    const t = (settleTime * i) / SPRING_SAMPLES;
    points.push(String(Number(position(t).toFixed(3))));
  }
  points.push('1');
  return {
    easing: `linear(${points.join(', ')})`,
    durationMs: Math.round(settleTime * 1000),
  };
}

const SUPPORTS_LINEAR_EASING =
  typeof CSS === 'undefined' ||
  CSS.supports('animation-timing-function', 'linear(0, 1)');
const SUPPORTS_ROUNDED_SCALE =
  typeof CSS === 'undefined' ||
  CSS.supports('scale', 'calc(round(nearest, 1, 2) / 2)');

// Older Steam clients lack linear(): fall back to an ease-out of similar
// length. It never overshoots, so Slide cannot run past the window edge.
/** A spring as CSS timing, or an ease-out of similar length without linear(). */
export function spring(options: SpringOptions): SpringTiming {
  if (SUPPORTS_LINEAR_EASING) return springEasing(options);
  return {
    easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
    durationMs: Math.round(options.visualDuration * 1300),
  };
}

const SPRING = {
  flip: spring({visualDuration: 0.5, bounce: 0.3}),
  subduedFlip: spring({visualDuration: 0.5, bounce: 0.22}),
};

const LIVE_TOAST = '.ac-toast:not(.ac-preview)';
const AT_EXIT = 'var(--toast-duration, 6000ms)';
const ACCELERATE = 'cubic-bezier(0.4, 0, 1, 1)';
// ACCELERATE_HARD ends vertical: its last frame was a 75px jump. This one
// leaves at a finite speed (the last frames step 56, 44, 36 px).
const LEAVE = 'cubic-bezier(0.5, 0, 0.85, 0.45)';
// Gravity: a fall gathers speed evenly, a rise loses it evenly.
const FALL = 'cubic-bezier(0.11, 0, 0.5, 0)';
const RISE = 'cubic-bezier(0.5, 1, 0.89, 1)';
// Brakes all the way in and stops: no overshoot and no slow last pixels.
const BRAKE = 'cubic-bezier(0.33, 1, 0.68, 1)';
const DECELERATE = 'cubic-bezier(0, 0.55, 0.45, 1)';
const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)';
// The small move against the exit's direction that some exits open with.
const GATHER = 'cubic-bezier(0.3, 0, 0.5, 1)';
// An exit's fade, spread over its length: with the movement's own easing it
// all fell in the last frames and the card seemed to be cut off. From `at`%
// the rest of the fade runs evenly.
const FADE_FROM = (at: number, opacity: number): string =>
  `${at}% { opacity: ${opacity}; animation-timing-function: linear; }`;
// Unfold's disc around the icon; --ac-disc-x/-y/-r follow the compact or a
// custom layout.
const DISC_CLIP =
  'inset(calc(var(--ac-disc-y) - var(--ac-disc-r)) calc(100% - var(--ac-disc-x) - var(--ac-disc-r)) calc(100% - var(--ac-disc-y) - var(--ac-disc-r)) calc(var(--ac-disc-x) - var(--ac-disc-r)) round var(--ac-disc-r))';
// Negative insets keep the glow inside the clip.
const OPEN_CLIP = 'inset(-48px round var(--ac-radius))';
// Moves the card so its icon disc sits at the card's centre.
const DISC_AT_CENTER = 'calc(50% - var(--ac-disc-x))';
// Entrance animations on the content fill backwards only: one still in effect
// when the exit animates the same property takes both off the compositor.
const TEXT_RISE =
  'ac-text-rise 380ms cubic-bezier(0.2, 0.8, 0.2, 1) 520ms backwards';
// Retro moves in steps of 33.3ms: two frames at 60 Hz, three at 90 Hz, so
// every step is held equally long on both Decks.
const RETRO_STEP_MS = 100 / 3;
const RETRO_ACROSS = 6;
const RETRO_DOWN = 7;
const RETRO_MS = Math.round((RETRO_ACROSS + RETRO_DOWN) * RETRO_STEP_MS);
// The box's poses in pixels of the 292x87 card (what it is in every preset),
// centred on a 160 x 63.5 point: widths in fours and heights of 3 mod 4 put
// every edge on a whole device pixel at UI scale 1 and 1.5, which the uniform
// steps (11.7, 58.4, ... px; 5.2, 16.9, ... px) did not.
const RETRO_CARD_W = 292;
const RETRO_CARD_H = 87;
const RETRO_WIDTHS = [12, 60, 108, 152, 200, 248];
const RETRO_HEIGHTS = [7, 19, 31, 43, 55, 67, 79];
const RETRO_LINE = RETRO_HEIGHTS[0];
const RETRO_POSES = RETRO_WIDTHS.length + RETRO_HEIGHTS.length;
const retroBeat = (n: number): number =>
  Math.round(RETRO_MS + n * RETRO_STEP_MS);
export const RETRO_PROGRESS_MS = retroBeat(3);
// Each pose held for one step: [share of the width, share of the height].
const RETRO_OPENING: Array<[number, number]> = [
  ...RETRO_WIDTHS.map((w): [number, number] => [
    w / RETRO_CARD_W,
    RETRO_LINE / RETRO_CARD_H,
  ]),
  ...RETRO_HEIGHTS.map((h): [number, number] => [1, h / RETRO_CARD_H]),
];
const retroPoses = (
  poses: Array<[number, number]>,
  property: string,
  lastExtra = '',
  snap = false,
): string =>
  poses
    .map(([x, y], n) => {
      const declarations = retroScale(x, y, property, snap);
      return `${Math.round((n / RETRO_POSES) * 100000) / 1000}% { ${declarations} ${n === poses.length - 1 ? lastExtra : ''} animation-timing-function: step-end; }`;
    })
    .join('\n        ');

function retroScale(
  x: number,
  y: number,
  property: string,
  snap: boolean,
): string {
  const scale = (w: number | string, h: number | string): string =>
    property === 'scale' ? `${w} ${h}` : `scale(${w}, ${h})`;
  const fallback = `${property}: ${scale(x, y)};`;
  if (!snap || !SUPPORTS_ROUNDED_SCALE) return fallback;
  // Snap each edge's inset to 2 CSS px, whole device pixels at 1x and 1.5x.
  // A client without round() will use the original proportions above.
  const snapped = (ratio: number, size: string): string =>
    ratio === 1
      ? '1'
      : `calc(max(1, ${size} - 2 * round(nearest, ${size} * ${(1 - ratio) / 2}, 2)) / ${size})`;
  return `${property}: ${scale(snapped(x, 'var(--ac-retro-w, 292)'), snapped(y, 'var(--ac-retro-h, 87)'))};`;
}

const RETRO_CLEAR_MS = Math.round(3 * RETRO_STEP_MS);
// Retro keeps the icon and text hidden until its box has opened.
const RETRO_SHOW = `ac-retro-show ${RETRO_MS}ms steps(1, end) backwards`;

const RETRO_ROWS = ['.ac-eyebrow', '.ac-title', ':is(.ac-desc, .ac-progress)'];
function retroRows(preserveHoth: boolean): string {
  const rows = preserveHoth
    ? [':nth-child(1)', ':nth-child(2)', ':nth-child(3)']
    : RETRO_ROWS;
  return rows
    .map(
      (row, index) =>
        `.ac-in-retro .ac-text > ${row} { animation: ac-retro-show ${retroBeat(index + 1)}ms steps(1, end) backwards; }`,
    )
    .join('\n      ');
}

const popEnter = (peak: number): string => `
      @keyframes ac-in-pop {
        0%   { scale: 0.6; animation-timing-function: cubic-bezier(0.3, 0.45, 0.5, 1); }
        44%  { scale: ${peak}; animation-timing-function: cubic-bezier(0.4, 0, 0.35, 1); }
        94%, 100% { scale: 1; }
      }`;

const bounceEnter = (finalRebound: number): string => `
      @keyframes ac-in-bounce {
        0% {
          opacity: 0;
          translate: 0 calc(var(--ac-fall) * var(--ac-side));
          animation-timing-function: ${FALL};
        }
        8% { opacity: 1; }
        31% { translate: 0 0; animation-timing-function: ${RISE}; }
        51.7% {
          translate: 0 calc(var(--ac-fall) * 0.444 * var(--ac-side));
          animation-timing-function: ${FALL};
        }
        72.4% { translate: 0 0; animation-timing-function: ${RISE}; }
        86.2% {
          translate: 0 calc(var(--ac-fall) * ${finalRebound} * var(--ac-side));
          animation-timing-function: ${FALL};
        }
        100% { opacity: 1; translate: 0 0; }
      }`;

// Vertical travel (--ac-fall) goes toward the nearest screen edge and stays
// inside the toast window: a centred card has ~21px on either side, a compact
// one ~8px. --ac-side is -1 at the top and 1 at the bottom; --ac-dx/--ac-dy
// point from the card to the edge it slides in from.
const ENTRANCES: Record<EntranceStyle, EntranceMotion> = {
  // Xbox One: the icon disc pops in at the centre with two ripples, then rides
  // to the left end while the pill grows out of it; the exit runs it back.
  unfold: {
    // No fill once it has arrived (as for Slide): in game, where the card
    // sits on a half pixel, a card left filling was drawn resampled.
    card: ['ac-in-unfold 1100ms backwards'],
    enter: `
      .ac-in-unfold { transform-origin: var(--ac-disc-x) var(--ac-disc-y); }
      .ac-in-unfold .ac-text { animation: ${TEXT_RISE}; }
      .ac-in-unfold .ac-icon::before, .ac-in-unfold .ac-icon::after {
        content: "";
        position: absolute;
        inset: -8px;
        z-index: -1;
        border-radius: 50%;
        background: rgb(var(--ac-accent-rgb) / 0.6);
        opacity: 0;
        /* No fill: a ripple left filling stays a compositor layer under the
           icon, the trophy over it gets one of its own and is drawn
           resampled (soft) at Steam's 1.5x UI scale. */
        animation: ac-ripple 600ms ease-out backwards;
      }
      .ac-compact .ac-in-unfold .ac-icon::before,
      .ac-compact .ac-in-unfold .ac-icon::after { inset: -6px; }
      .ac-in-unfold .ac-icon::after {
        background: rgb(var(--ac-accent-rgb) / 0.35);
        animation-delay: 100ms;
      }
      /* The card's slide to the left (translate) has keyframes of its own in
         here, so it comes home a little ahead of the mask and the pill's
         right end is back inside the window (320px) before the mask opens
         past it. One animation: slide and mask can never drift apart. */
      @keyframes ac-in-unfold {
        0% {
          opacity: 0;
          scale: 0.1;
          clip-path: ${DISC_CLIP};
          translate: ${DISC_AT_CENTER} 0;
          animation-timing-function: ${DECELERATE};
        }
        9%  { opacity: 1; }
        15% { scale: 1.1; animation-timing-function: ease-in-out; }
        /* The pill starts to open while the disc is still settling. */
        17% {
          clip-path: ${DISC_CLIP};
          animation-timing-function: cubic-bezier(0.6, 0, 0.25, 1);
        }
        17.01% {
          translate: ${DISC_AT_CENTER} 0;
          animation-timing-function: cubic-bezier(0.69, 0, 0.64, 0.52);
        }
        22% { scale: 1; }
        51% {
          translate: 12px 0;
          animation-timing-function: cubic-bezier(0.09, 0.56, 0.4, 1);
        }
        76%, 100% {
          opacity: 1;
          scale: 1;
          clip-path: ${OPEN_CLIP};
          translate: 0 0;
        }
      }
      @keyframes ac-ripple {
        0%   { opacity: 0; scale: 0.1; }
        30%  { opacity: 1; }
        80%  { opacity: 0.8; scale: 1; }
        100% { opacity: 0; scale: 1; }
      }
      @keyframes ac-text-rise {
        from { opacity: 0; transform: translateY(10px); }
      }`,
    // The slide and pulse start a frame after the mask (4.3%), so the pill's
    // right end is not dragged past the window's edge (320px) while the mask
    // is still wide. One animation, with the mask in it: Chrome keeps it off
    // the compositor, so the pulse to 1.1 waiting in it does not make the
    // whole toast be drawn at 1.1 and shown shrunk (soft) until then.
    exit: 'ac-out-unfold 460ms',
    exitRoot: 'transform-origin: var(--ac-disc-x) var(--ac-disc-y);',
    exitRules: `
      /* The text leaves through two registered values that its opacity and
         translate read: an opacity or transform animation waiting on it keeps
         the text in a compositor layer of its own for the whole toast, and in
         game at the bottom (half a device pixel at Steam's 1.5x UI scale) that
         layer is drawn resampled. Custom properties need no layer. */
      @property --ac-text-dim {
        syntax: "<number>";
        inherits: false;
        initial-value: 1;
      }
      @property --ac-text-lift {
        syntax: "<length>";
        inherits: false;
        initial-value: 0px;
      }
      ${LIVE_TOAST} .ac-in-unfold .ac-text {
        opacity: var(--ac-text-dim, 1);
        translate: 0 var(--ac-text-lift, 0px);
        animation:
          ${TEXT_RISE},
          ac-text-out 200ms ${ACCELERATE} calc(${AT_EXIT} - 120ms) forwards;
      }
      @keyframes ac-text-out {
        to { --ac-text-dim: 0; --ac-text-lift: -12px; }
      }
      @keyframes ac-out-unfold {
        0% {
          clip-path: ${OPEN_CLIP};
          opacity: 1;
          transform: translateX(0) scale(1);
          animation-timing-function: cubic-bezier(0.65, 0, 0.35, 1);
        }
        4.3% {
          transform: translateX(0) scale(1);
          animation-timing-function: cubic-bezier(0.65, 0, 0.35, 1);
        }
        62% {
          clip-path: ${DISC_CLIP};
          opacity: 1;
          transform: translateX(${DISC_AT_CENTER}) scale(1);
          animation-timing-function: ease-out;
        }
        75% {
          transform: translateX(${DISC_AT_CENTER}) scale(1.1);
          animation-timing-function: ${ACCELERATE};
        }
        /* Gone a step before the window is hidden: no ghost of the disc. */
        94% { clip-path: ${DISC_CLIP}; opacity: 0; }
        100% {
          clip-path: ${DISC_CLIP};
          opacity: 0;
          transform: translateX(${DISC_AT_CENTER}) scale(0.1);
        }
      }`,
  },
  // PlayStation: settles in from the nearest screen edge, with one pass of
  // light around the icon.
  drop: {
    card: ['ac-fade-in 160ms ease-out both', 'ac-in-drop 420ms both'],
    enter: `
      .ac-toast:not(.ac-gold):not(.ac-platinum) .ac-in-drop .ac-ring {
        opacity: 1;
        --ac-ring-light: conic-gradient(from 0deg, transparent 0 62%, rgb(255 255 255 / 0.85) 82%, transparent 100%);
      }
      .ac-toast:not(.ac-gold):not(.ac-platinum) .ac-in-drop .ac-ring::before {
        animation: ac-spin-once 1.1s ease-out 350ms both;
      }
      /* Arrives at speed, sinks a little past its place and comes back: a
         landing. (Giving back toward where it came from read as a wobble.) */
      @keyframes ac-in-drop {
        0% {
          translate: 0 calc(var(--ac-fall) * var(--ac-side));
          animation-timing-function: cubic-bezier(0.3, 0, 0.7, 0.6);
        }
        50% { translate: 0 0; animation-timing-function: cubic-bezier(0.2, 0.7, 0.4, 1); }
        66% {
          translate: 0 calc(var(--ac-fall) * -0.09 * var(--ac-side));
          animation-timing-function: cubic-bezier(0.4, 0, 0.3, 1);
        }
        100% { translate: 0 0; }
      }
      @keyframes ac-spin-once {
        from { transform: rotate(0turn); opacity: 1; }
        to   { transform: rotate(1turn); opacity: 0; }
      }`,
    // A lift, then a fall that has covered a readable part of its way before
    // the fade begins (the fall alone used to be 1.5 px when it started).
    exit: 'ac-out-drop 440ms',
    exitRules: `
      @keyframes ac-out-drop {
        0% {
          transform: translateY(0);
          opacity: 1;
          animation-timing-function: ${GATHER};
        }
        14% {
          transform: translateY(calc(var(--ac-fall) * -0.1 * var(--ac-side)));
          animation-timing-function: cubic-bezier(0.35, 0, 0.7, 0.5);
        }
        ${FADE_FROM(62, 1)}
        96%, 100% { opacity: 0; }
        100% { transform: translateY(calc(var(--ac-fall) * var(--ac-side))); }
      }`,
  },
  slide: {
    // No fill once it has arrived: a card left filling stays a compositor
    // layer under the root's waiting exit, and at 1x Chrome showed it half a
    // pixel off (soft letters for the whole toast). At rest it is the plain
    // card.
    card: [
      'ac-fade-in 140ms ease-out backwards',
      `ac-in-slide 420ms ${BRAKE} backwards`,
    ],
    enter: `
      @keyframes ac-in-slide {
        from { translate: calc(var(--ac-dx) * 115%) calc(var(--ac-dy) * var(--ac-fall)); }
        to   { translate: 0 0; }
      }`,
    exit: 'ac-out-slide 420ms',
    // From the side the card leaves the window whole. A centred one has only
    // --ac-fall of room (its own height was sliced by the window), so it fades.
    exitRules: `
      .ac-toast[data-edge~="center"] { --ac-slide-mid: 0.75; --ac-slide-end: 0; }
      @keyframes ac-out-slide {
        0% {
          transform: translate(0, 0);
          opacity: 1;
          animation-timing-function: ${GATHER};
        }
        20% {
          transform: translate(calc(var(--ac-dx) * -4px), calc(var(--ac-dy) * -3px));
          opacity: 1;
          animation-timing-function: ${LEAVE};
        }
        60% { opacity: var(--ac-slide-mid, 1); animation-timing-function: linear; }
        100% {
          transform: translate(calc(var(--ac-dx) * 115%), calc(var(--ac-dy) * var(--ac-fall)));
          opacity: var(--ac-slide-end, 1);
        }
      }`,
  },
  pop: {
    // No fill once it has arrived, as for Slide.
    card: ['ac-fade-in 90ms ease-out backwards', 'ac-in-pop 340ms backwards'],
    enter: popEnter(1.06),
    // The released frames. Each transform starts with a perspective, which
    // changes nothing in a flat scale but keeps Chrome from working out the
    // animation's largest scale: with a plain scale(1.03) waiting in it, the
    // whole toast was drawn at 1.03 from its first frame and shown shrunk, so
    // every letter was soft until the exit.
    exit: 'ac-out-pop 320ms',
    exitRules: `
      @keyframes ac-out-pop {
        0% {
          transform: perspective(800px) scale(1);
          opacity: 1;
          animation-timing-function: ${GATHER};
        }
        24% {
          transform: perspective(800px) scale(1.03);
          opacity: 1;
          animation-timing-function: cubic-bezier(0.45, 0, 0.9, 0.6);
        }
        ${FADE_FROM(66, 0.6)}
        100% { transform: perspective(800px) scale(0.84); opacity: 0; }
      }`,
  },
  // Gravity toward the nearest screen edge: two decaying bounces with squash
  // and stretch; the exit hops away from the edge, then falls toward it.
  bounce: {
    card: ['ac-in-bounce 840ms both'],
    // Each rebound is two thirds as fast as the fall before it: 44% as high
    // and two thirds as long (8 px, then 3.5 px of an 18 px fall). The card
    // keeps its shape, so the letters do too.
    enter: bounceEnter(0.198),
    exit: 'ac-out-bounce 400ms',
    exitRules: `
      @keyframes ac-out-bounce {
        0% {
          transform: none;
          opacity: 1;
          animation-timing-function: ${DECELERATE};
        }
        30% {
          transform: translateY(calc(var(--ac-fall) * -0.35 * var(--ac-side)));
          animation-timing-function: ${LEAVE};
        }
        52% { opacity: 1; animation-timing-function: cubic-bezier(0.4, 0, 0.9, 0.7); }
        /* Gone before the last frame, so nothing half-faded is cut off. */
        92%, 100% { opacity: 0; }
        100% { transform: translateY(calc(var(--ac-fall) * var(--ac-side))); }
      }`,
  },
  fade: {
    card: ['ac-in-fade 520ms cubic-bezier(0.3, 0.6, 0.5, 1) both'],
    enter: `
      @keyframes ac-in-fade {
        0%   { opacity: 0; filter: blur(10px); scale: 1.05; }
        40%  { filter: blur(0px); }
        55%  { opacity: 1; scale: 1; }
        100% { opacity: 1; filter: none; scale: 1; }
      }`,
    exit: 'ac-out-fade 380ms cubic-bezier(0.4, 0, 0.6, 1)',
    exitRules: `
      @keyframes ac-out-fade {
        82% { opacity: 0; filter: blur(8px); }
        100% { opacity: 0; filter: blur(8px); transform: scale(0.97); }
      }`,
  },
  // A sign hinged on the edge nearest the screen's: swings in, then flips away.
  flip: {
    card: [
      // No fill once it has arrived, as for Slide.
      'ac-fade-in 160ms cubic-bezier(0.4, 0, 0.5, 1) backwards',
      `ac-in-flip ${SPRING.flip.durationMs}ms ${SPRING.flip.easing} backwards`,
    ],
    enter: `
      .ac-in-flip { transform-origin: 50% calc(50% + 50% * var(--ac-side)); }
      @keyframes ac-in-flip {
        from { transform: perspective(700px) rotateX(calc(var(--ac-side) * 90deg)); }
        to   { transform: perspective(700px) rotateX(0deg); }
      }`,
    exit: 'ac-out-flip 420ms',
    exitRoot: 'transform-origin: 50% calc(50% - 50% * var(--ac-side));',
    exitRules: `
      @keyframes ac-out-flip {
        0% {
          transform: perspective(700px) rotateX(0deg);
          opacity: 1;
          animation-timing-function: ${GATHER};
        }
        18% {
          transform: perspective(700px) rotateX(calc(var(--ac-side) * 8deg));
          animation-timing-function: cubic-bezier(0.4, 0, 0.9, 0.7);
        }
        ${FADE_FROM(52, 1)}
        96% { opacity: 0; }
        100% {
          transform: perspective(700px) rotateX(calc(var(--ac-side) * -95deg));
          opacity: 0;
        }
      }`,
  },
  retro: retroEntrance(true),
};

// 16-bit text box: opens from a dot to a line to full height in hard steps,
// content after.
function retroEntrance(preserveHoth: boolean): EntranceMotion {
  return {
    // No fill once it has arrived, as for Slide.
    card: [`ac-in-retro ${RETRO_MS}ms backwards`],
    enter: `
      .ac-in-retro .ac-icon { animation: ${RETRO_SHOW}; }
      /* The box fills line by line, a step apart, like a text box. */
      ${retroRows(preserveHoth)}
      @keyframes ac-in-retro {
        ${retroPoses(RETRO_OPENING, 'scale', '', !preserveHoth)}
        100% { scale: 1 1; }
      }
      @keyframes ac-retro-show { from { opacity: 0; } to { opacity: 1; } }`,
    exit: `ac-out-retro ${RETRO_MS}ms`,
    exitRules: `
      /* Text and icon dim in three steps through a registered number that
         their opacity reads: an opacity animation waiting on them keeps each
         in a compositor layer of its own for the whole toast, and the trophy
         or the type in it is drawn resampled (soft) at Steam's 1.5x UI scale.
         A custom property needs no layer. */
      @property --ac-retro-dim {
        syntax: "<number>";
        inherits: false;
        initial-value: 1;
      }
      ${LIVE_TOAST} .ac-in-retro .ac-text,
      ${LIVE_TOAST} .ac-in-retro .ac-icon {
        opacity: var(--ac-retro-dim, 1);
        animation:
          ${RETRO_SHOW},
          ac-retro-dim ${RETRO_CLEAR_MS}ms steps(3, end) calc(${AT_EXIT} - ${RETRO_CLEAR_MS}ms) forwards;
      }
      @keyframes ac-retro-dim { to { --ac-retro-dim: 0; } }
      /* The entrance's poses backwards: down to the line, along to the dot,
         the dot held for a step, then gone. */
      @keyframes ac-out-retro {
        ${retroPoses([...RETRO_OPENING].reverse(), 'transform', 'opacity: 1;', !preserveHoth)}
        100% { ${retroScale(...RETRO_OPENING[0], 'transform', !preserveHoth)} opacity: 0; }
      }`,
  };
}

// A toast that simply appeared simply goes: a short fade with a slight lean
// toward its edge.
// The fade eases out of its last frames too: with an ease-in alone the last
// visible frame was at 8.5% opacity and the next at 0.
const PLAIN_EXIT = 'ac-out 320ms cubic-bezier(0.4, 0, 0.7, 1)';
const PLAIN_EXIT_KEYFRAMES = `
  @keyframes ac-out {
    to {
      opacity: 0;
      transform: translate(calc(var(--ac-dx) * 6px), calc(var(--ac-dy) * 6px));
    }
  }`;

/** An animation in a sprite sheet: its first frame and its frames' times. */
export interface SheetTag {
  from: number;
  durations: readonly number[];
}

/**
 * Keyframes that move a sprite sheet's strip (columns x rows frames, each the
 * size of its window) through a tag's frames, holding each for its own time,
 * and then rest on frame 0, which sheets keep empty, for `restMs`. Run them
 * with step-end; `ms` is the whole cycle.
 */
export function sheetSteps(
  name: string,
  columns: number,
  rows: number,
  tag: SheetTag,
  restMs = 0,
): {keyframes: string; ms: number} {
  const ms = tag.durations.reduce((sum, time) => sum + time, restMs);
  const at = (elapsed: number): string =>
    `${Math.round((elapsed / ms) * 100000) / 1000}%`;
  const show = (frame: number): string =>
    `translate: ${-(frame % columns) * (100 / columns)}% ${-Math.floor(frame / columns) * (100 / rows)}%;`;
  let elapsed = 0;
  const steps = tag.durations.map((time, n) => {
    const step = `${at(elapsed)} { ${show(tag.from + n)} }`;
    elapsed += time;
    return step;
  });
  if (restMs > 0) steps.push(`${at(elapsed)} { translate: 0 0; }`);
  return {
    keyframes: `@keyframes ${name} { ${steps.join(' ')} 100% { translate: 0 0; } }`,
    ms,
  };
}

/** The entrances with their exits, and the exit of a toast without one. */
export interface MotionSet {
  entrances: Record<EntranceStyle, EntranceMotion>;
  plainExit: string;
  plainExitKeyframes: string;
}

const MOTION: MotionSet = {
  entrances: ENTRANCES,
  plainExit: PLAIN_EXIT,
  plainExitKeyframes: PLAIN_EXIT_KEYFRAMES,
};

interface MotionOptions {
  preserveHoth?: boolean;
  durationMs?: number;
  reveal?: TrophyReveal;
  brilliant?: boolean;
}

const RETRO_ENTRANCE = retroEntrance(false);

function refineEntrance(
  style: EntranceStyle,
  entrance: EntranceMotion,
  {durationMs, reveal, brilliant}: MotionOptions,
): EntranceMotion {
  switch (style) {
    case 'drop':
      // The trace has left the icon before a short toast's reveal starts.
      if (
        durationMs !== undefined && durationMs <= 4000 &&
        reveal && reveal !== 'off' && reveal !== 'trophy'
      ) {
        return {
          ...entrance,
          enter: `${entrance.enter}
          .ac-toast:not(.ac-gold):not(.ac-platinum) .ac-in-drop .ac-ring::before {
            animation-duration: 700ms;
          }`,
        };
      }
      return entrance;
    case 'pop':
      return brilliant ? {...entrance, enter: popEnter(1.04)} : entrance;
    case 'bounce':
      return durationMs !== undefined && durationMs <= 3000
        ? {...entrance, enter: bounceEnter(0.099)}
        : entrance;
    case 'fade':
      return {
        ...entrance,
        exitRules: `
        @keyframes ac-out-fade {
          0% { opacity: 1; filter: blur(0px) contrast(1); }
          82% { opacity: 0; filter: blur(4px) contrast(0.82); }
          100% { opacity: 0; filter: blur(4px) contrast(0.82); transform: scale(0.97); }
        }`,
      };
    case 'flip':
      return {
        ...entrance,
        card: [
          entrance.card[0],
          `ac-in-flip ${SPRING.subduedFlip.durationMs}ms ${SPRING.subduedFlip.easing} backwards`,
        ],
      };
    case 'retro':
      return RETRO_ENTRANCE;
    default:
      return entrance;
  }
}

/**
 * Returns the CSS for an entrance (or none) and its matching exit, from
 * `motion`: today's, or the released set a platinum celebration keeps.
 */
export function motionCss(
  style: EntranceStyle | null,
  motion: MotionSet = MOTION,
  options: MotionOptions = {},
): MotionParts {
  const entrance = style
    ? motion === MOTION && !options.preserveHoth
      ? refineEntrance(style, motion.entrances[style], options)
      : motion.entrances[style]
    : null;
  const cardRule = (list: string[]): string =>
    `.ac-card { animation: ${list.length > 0 ? list.join(', ') : 'none'}; }`;
  // !important: the root is GamepadToastPopup's direct child, which Steam
  // animates itself.
  const exitRule = (animation: string, root = ''): string =>
    `${LIVE_TOAST} { ${root} animation: ${animation} ${AT_EXIT} forwards !important; }`;
  const full = entrance
    ? `${cardRule(entrance.card)}
      ${entrance.enter}
      ${exitRule(entrance.exit, entrance.exitRoot)}
      ${entrance.exitRules}`
    : `${cardRule([])}
      ${exitRule(motion.plainExit)}
      ${motion.plainExitKeyframes}`;
  return {
    always: `
      .ac-toast {
        --ac-disc-x: 38px;
        --ac-disc-y: 50%;
        --ac-disc-r: 32px;
        --ac-fall: 18px;
        --ac-side: 1;
        --ac-dx: 1;
        --ac-dy: 0;
      }
      .ac-toast.ac-compact { --ac-disc-x: 32px; --ac-disc-r: 26px; --ac-fall: 6px; }
      .ac-toast[data-edge~="top"] { --ac-side: -1; }
      .ac-toast[data-edge~="left"] { --ac-dx: -1; }
      .ac-toast[data-edge~="center"] { --ac-dx: 0; --ac-dy: var(--ac-side); }
      @keyframes ac-fade-in { from { opacity: 0; } }`,
    full,
    reduced: `
      ${cardRule(entrance ? ['ac-fade-in 200ms ease-out both'] : [])}
      ${exitRule('ac-rm-out 250ms ease-out')}
      @keyframes ac-rm-out { to { opacity: 0; } }`,
  };
}

// The earliest a reveal starts: every entrance has settled (Xbox One opens its
// pill by ~880 ms).
const EARLIEST_REVEAL_MS = 1100;
// The latest: centred alone, the wait for the trophy grows with the display
// time (5.4 s of a 12 s toast). Long enough to read the toast first.
const LATEST_REVEAL_MS = 3200;
const REVEAL_FACE = '.ac-reveal .ac-face';
const REVEAL_TROPHY = '.ac-reveal .ac-trophy';
const REVEAL_FX = '.ac-reveal .ac-reveal-fx';
const ICON_SIZE = 'var(--ac-icon-size)';

// Two faces with hidden backs: the icon winds up, lifts off the card as it
// turns away, and the trophy swings a little past flat before it settles.
const SPIN_MS = 660;
// Share of the time (%), the icon's turn (deg), scale and the easing to the
// next beat; the trophy is the same turn half a revolution behind. The turn
// meets edge-on at its top speed (one easing ends at 2.2 times the average
// speed, the next starts at the same), where it used to slow to 9 degrees a
// frame and then kick to 20 right after.
const SPIN_BEATS: Array<[number, number, number, string]> = [
  [0, 0, 1, 'cubic-bezier(0.3, 0, 0.4, 1)'],
  [10, -12, 0.97, 'cubic-bezier(0.5, 0, 0.75, 0.7)'],
  [44, 90, 1.06, 'cubic-bezier(0.15, 0.5, 0.4, 1)'],
  [78, 189, 1.02, 'cubic-bezier(0.4, 0, 0.3, 1)'],
  [100, 180, 1, 'linear'],
];

function spinReveal(start: number): string {
  const timing = `${SPIN_MS}ms linear ${start}ms`;
  const frames = (offset: number): string =>
    SPIN_BEATS.map(
      ([at, turn, size, easing]) =>
        `${at}% { transform: perspective(300px) rotateY(${turn + offset}deg) scale(${size}); animation-timing-function: ${easing}; }`,
    ).join('\n');
  // Neither side keeps a transform while it is the one on show: Chrome draws
  // a transformed layer resampled, half a pixel soft on an odd-height card.
  return `
    ${REVEAL_FACE} { backface-visibility: hidden; }
    ${REVEAL_FACE} { animation: ac-face-out-180 ${timing} forwards, ${tidy(start + SPIN_MS)}; }
    /* The trophy is switched on as both sides stand edge-on (the ${SPIN_BEATS[2][0]}% key),
       rather than hidden by its back: backface-visibility keeps an element a
       compositor layer for good, and the trophy at rest was drawn resampled.
       It waits in its delay (hidden by the fill), so nothing ticks until then. */
    ${REVEAL_TROPHY} {
      animation:
        ac-face-in-180 ${timing} backwards,
        ac-unseen 1ms ${Math.round(start + (SPIN_MS * SPIN_BEATS[2][0]) / 100) - 1}ms backwards;
    }
    @keyframes ac-unseen { from, to { visibility: hidden; } }
    ${TIDY}
    @keyframes ac-face-out-180 { ${frames(0)} }
    @keyframes ac-face-in-180 { ${frames(-180)} }`;
}

/** A data URI of ASCII pixel art; each character in `colors` paints its cells. */
function pixelSvg(rows: string[], colors: Record<string, string>): string {
  const paths = Object.entries(colors).map(([char, fill]) => {
    const cells = rows
      .flatMap((row, y) =>
        [...row].map((cell, x) => (cell === char ? `M${x} ${y}h1v1h-1z` : '')),
      )
      .join('');
    return cells ? `<path fill="${fill}" d="${cells}"/>` : '';
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${rows[0].length} ${rows.length}" shape-rendering="crispEdges">${paths.join('')}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

// Keyframes that switch layers on one per step, in order; `property` lists each
// layer's size once it is on and `0 0` before.
function layerSteps(
  name: string,
  property: string,
  sizes: string[],
  steps: number,
  fixed = '',
  at?: number[],
): string {
  const frames = [...Array(steps + 1).keys()].map((shown) => {
    const list = sizes.map((size, i) => (i < shown ? size : '0 0'));
    return `${at ? at[shown] : (shown * 100) / steps}% { ${property}: ${fixed}${list.join(', ')}; }`;
  });
  return `@keyframes ac-${name} { ${frames.join('\n')} }`;
}

const SOLID = 'linear-gradient(#000 0 0)';
const FX_LIFE =
  '@keyframes ac-fx-life { from { opacity: 1; } to { opacity: 0; } }';
// Once a reveal is over, what it used is taken off the screen: an animation
// left filling keeps its element a compositor layer, the trophy over it gets
// a layer of its own and is drawn resampled (soft) at Steam's 1.5x UI scale.
// Visibility is not a compositor property, so this needs no layer itself.
const TIDY = '@keyframes ac-tidy { to { visibility: hidden; } }';
const tidy = (at: number): string => `ac-tidy 1ms ${Math.ceil(at)}ms forwards`;

// Little pixel aliens eat the art from the bottom-left corner to the top-right
// one: a staircase twice as wide as the icon slides right one eighth of the
// icon per step, and the aliens ride its edge, more of them where it is longer.
const EAT_STEPS = 16;
const EAT_MS = 70;
// Row r of the staircase covers r + 9 of its 16 columns. Gradients, unlike an
// image mask, apply from the first frame: Chrome paints an undecoded mask image
// as no mask, which showed the trophy early under Retro's hidden icon. Rows
// overlap by 1px: an eighth of a custom icon size, or of a zoomed preview, is
// not a whole device pixel, and the seams showed the icon through the trophy.
const STAIR_ROWS = [...Array(8).keys()];
// Two frames: antennae and legs wiggle while the mouth chomps.
const ALIEN_CHOMP = ['#...#', '.###.', '#E#E#', '##M##', '.#.#.'];
const ALIEN_SHUT = ['.#.#.', '.###.', '#E#E#', '#####', '#...#'];
// Offset of each alien along the edge, in eighths of the icon, and its body in
// the achievement's tier colors.
const ALIENS: Array<[number, string]> = [
  [-3, 'var(--ac-tier-light)'],
  [-1, 'var(--ac-tier)'],
  [1, 'var(--ac-tier)'],
  [3, 'var(--ac-tier-light)'],
];

// The Pixel Eater a platinum toast keeps (guarded by tests/toast.test.mjs).
function pixelsRevealReleased(start: number): string {
  const eighth = `${ICON_SIZE} / 8`;
  const timing = `${EAT_STEPS * EAT_MS}ms steps(1, end) ${start}ms`;
  const aliens = ALIENS.map(([offset, body], n) => {
    // Step j eats the cells with column - row = j - 7; the 10px alien sits
    // centred on that edge, hidden while it is off the icon.
    const frames = [...Array(EAT_STEPS).keys()].map((j) => {
      const x = (j + 1) / 2 + offset;
      const y = (15 - j) / 2 + offset;
      const inside = x >= 0 && x <= 8 && y >= 0 && y <= 8;
      return `${(j * 100) / EAT_STEPS}% {
        opacity: ${inside ? 1 : 0};
        translate: calc(${eighth} * ${x} - 5px) calc(${eighth} * ${y} - 5px);
      }`;
    });
    const palette = {'#': body, 'E': '#111', 'M': '#2a0a12'};
    return `
      ${REVEAL_FX} i:nth-child(${n + 1}) {
        animation:
          ac-alien-${n} ${timing} both,
          ac-chomp-${n} ${EAT_MS * 2}ms steps(1, end) ${start + n * EAT_MS}ms ${EAT_STEPS / 2};
      }
      @keyframes ac-alien-${n} { ${frames.join('\n')} 100% { opacity: 0; } }
      @keyframes ac-chomp-${n} {
        0%  { box-shadow: ${rowsSprite(ALIEN_CHOMP, palette).join(', ')}; }
        50% { box-shadow: ${rowsSprite(ALIEN_SHUT, palette).join(', ')}; }
      }`;
  });
  const stairsAt = (x: string): string =>
    STAIR_ROWS.map((row) => `${x} calc(${eighth} * ${row})`).join(', ');
  return `
    ${REVEAL_TROPHY} {
      -webkit-mask-image: ${STAIR_ROWS.map(() => SOLID).join(', ')};
      -webkit-mask-repeat: no-repeat;
      -webkit-mask-size: ${STAIR_ROWS.map((row) => `calc(${eighth} * ${row + 9}) calc(${eighth} + 1px)`).join(', ')};
      animation: ac-eaten ${EAT_STEPS * EAT_MS}ms steps(${EAT_STEPS}, end) ${start}ms both;
    }
    @keyframes ac-eaten {
      from { -webkit-mask-position: ${stairsAt(`calc(${ICON_SIZE} * -2)`)}; }
      to   { -webkit-mask-position: ${stairsAt('0px')}; }
    }
    ${REVEAL_FX} { animation: ac-fx-life ${timing} forwards; }
    ${FX_LIFE}
    ${aliens.join('')}`;
}

// The staircase's last three diagonals leave a few cells along the circle's
// rim for 175 ms while the aliens hang on past them, so the last bite takes
// them all at once: twelve ticks of one diagonal each, then the final bite
// with the jaws closed on it.
const EAT_BITES = 13;
const EAT_TICKS = EAT_BITES + 1;
// The closed jaws stay half a tick, two frames at 60 Hz, then everything goes.
const EAT_TOTAL_MS = EAT_BITES * EAT_MS + EAT_MS / 2;

function pixelsReveal(start: number, preserveHoth: boolean): string {
  const eighth = `${ICON_SIZE} / 8`;
  const timing = `${EAT_TOTAL_MS}ms steps(1, end) ${start}ms`;
  const aliens = ALIENS.map(([offset, body], n) => {
    // Step j eats the cells with column - row = j - 7. The last bite removes
    // the mask at once, so the mouths stay on the preceding stair for it.
    const frames = [...Array(EAT_TICKS).keys()].map((j) => {
      const at = preserveHoth ? j : Math.min(j, EAT_BITES - 1);
      const diagonalY = (15 - at) / 2 + offset;
      const row = Math.floor(diagonalY);
      const x = preserveHoth ? (at + 1) / 2 + offset : row + at - 7;
      const y = preserveHoth ? diagonalY : row + 0.5;
      const inside = x >= 0 && x <= 8 && y >= 0 && y <= 8;
      return `${(j * EAT_MS * 100) / EAT_TOTAL_MS}% {
        opacity: ${inside ? 1 : 0};
        translate: calc(${eighth} * ${x} - 5px) calc(${eighth} * ${y} - 5px);
      }`;
    });
    const palette = {'#': body, 'E': '#111', 'M': '#2a0a12'};
    return `
      ${REVEAL_FX} i:nth-child(${n + 1}) {
        animation:
          ac-alien-${n} ${timing} both,
          ac-chomp-${n} ${EAT_MS * 2}ms steps(1, end) ${start + n * EAT_MS}ms ${Math.ceil(EAT_TOTAL_MS / (EAT_MS * 2))};
      }
      @keyframes ac-alien-${n} { ${frames.join('\n')} 100% { opacity: 0; } }
      @keyframes ac-chomp-${n} {
        0%  { box-shadow: ${rowsSprite(ALIEN_CHOMP, palette).join(', ')}; }
        50% { box-shadow: ${rowsSprite(ALIEN_SHUT, palette).join(', ')}; }
      }`;
  });
  const stairsAt = (x: string): string =>
    STAIR_ROWS.map((row) => `${x} calc(${eighth} * ${row})`).join(', ');
  const stairs = [...Array(EAT_TICKS).keys()].map((k) => {
    const x = k < EAT_BITES ? `calc(${ICON_SIZE} * ${-2 + k / 8})` : '0px';
    return `${(k * EAT_MS * 100) / EAT_TOTAL_MS}% { -webkit-mask-position: ${stairsAt(x)}; }`;
  });
  return `
    /* The mask is in the keyframes and nothing fills after them: at rest the
       trophy has no mask, so it is the same picture as without a reveal (a
       mask left on it showed faint seams between its rows at 1.5x). */
    ${REVEAL_TROPHY} { animation: ac-eaten ${timing} backwards; }
    @keyframes ac-eaten {
      from, to {
        -webkit-mask-image: ${STAIR_ROWS.map(() => SOLID).join(', ')};
        -webkit-mask-repeat: no-repeat;
        -webkit-mask-size: ${STAIR_ROWS.map((row) => `calc(${eighth} * ${row + 9}) calc(${eighth} + 1px)`).join(', ')};
      }
      ${stairs.join('\n')}
      100% { -webkit-mask-position: ${stairsAt('0px')}; }
    }
    ${REVEAL_FX} { animation: ac-fx-life ${timing} forwards, ${tidy(start + EAT_TOTAL_MS)}; }
    ${FX_LIFE}
    ${TIDY}
    ${aliens.join('')}`;
}

// The art takes a volley of laser bolts from the right: each burns a glowing
// scorch mark, with a flash and a kick, then the pixel fireball blows the art
// away and leaves the trophy standing in the smoke.
// Time from each bolt's impact to the next: the volley builds.
const LASER_GAPS_MS = [150, 120, 100, 70];
// Where each impact falls after the first (ms), and the shared clock's one
// step before the first impact and its length after the last.
const LASER_AT_MS = LASER_GAPS_MS.reduce<number[]>(
  (at, gap) => [...at, at[at.length - 1] + gap],
  [0],
);
const LASER_LEAD_MS = 110;
const LASER_TAIL_MS = 110;
const FLASH_MS = 50;
const LASER_FLIGHT_MS = 60;
const FIREBALL_FRAME_MS = 80;
const LASER_HITS: Array<[number, number]> = [
  [0.66, 0.34],
  [0.34, 0.6],
  [0.72, 0.7],
  [0.42, 0.24],
  [0.26, 0.8],
];
const KICKS: Array<[number, number]> = [
  [2, -1],
  [-2, 1],
  [1, 2],
  [-1, -2],
  [2, 1],
  [-2, -1],
  [1, 2],
];
// K: charred core, D: burn, O and o: glowing and cooling embers, y: sparks.
const SCORCH = [
  '...o.y....',
  '..oyOyo...',
  '.oO.KK.oy.',
  'yOKKKKKOo.',
  '.oKKDDKKO.',
  'oyKDDDKKy.',
  '.OKKDKKOo.',
  '..oKKKO.y.',
  '.y.oOo....',
  '....y.....',
];
const SCORCH_COLORS = {
  K: '#1a0a06',
  D: '#3a1208',
  O: '#ff7a1a',
  o: '#b8360f',
  y: '#ffd34d',
};
const FLASH = ['..o..', '.oWo.', 'oWWWo', '.oWo.', '..o..'];
const FLASH_COLORS = {o: '#ffcf4a', W: '#ffffff'};
const LASER = rowsSprite(['rRRWWRRr'], {
  r: '#a80000',
  R: '#ff2b2b',
  W: '#ffd6d6',
}).join(', ');

// The shared fireball ends in two frames of grey ash; Laser lets them thin
// out over the trophy instead of hiding it at full strength.
const ASH_FADE = [0.35, 0.12];
const HOTH_ASH_FADE = [0.5, 0.2];
const SETTLE_MS = 340;
// The ash frames keep the fireball's holes and smoke but lose its last red
// cells, which tinted the cup, and the trophy starts to grow as the smoke
// begins to thin (the fourth frame), so the blast carries it out instead of
// the cup waiting small under the ash.
const ASH_FROM = 4;
const SETTLE_AT_FRAME = 3;
// Each bolt pushes the art the way it was travelling (left), a little up or
// down with where it struck; the jolt eases off over three frames.
const LASER_KICKS: Array<[number, number]> = [
  [-2, -1],
  [-2, 0],
  [-2, 1],
  [-2, -1],
  [-2, 1],
];
const LEGACY_LASER_MS =
  2 * LASER_FLIGHT_MS +
  4 * 110 +
  fireballFrames().length * FIREBALL_FRAME_MS +
  300;
const LASER_MS =
  LASER_FLIGHT_MS +
  LASER_AT_MS[LASER_AT_MS.length - 1] +
  FLASH_MS +
  Math.max(
    fireballFrames().length * FIREBALL_FRAME_MS,
    SETTLE_AT_FRAME * FIREBALL_FRAME_MS + SETTLE_MS,
  );

function laserReveal(start: number, preserveHoth: boolean): string {
  const at = (fraction: number, half: number): string =>
    `calc(${ICON_SIZE} * ${fraction} - ${half}px)`;
  const impact = (k: number): number =>
    start + LASER_FLIGHT_MS + LASER_AT_MS[k];
  const bolts = LASER_HITS.map(
    ([x, y], k) => `
      ${REVEAL_FX} i:nth-child(${k + 1}) {
        z-index: 2;
        box-shadow: ${LASER};
        animation: ac-laser-${k} ${LASER_FLIGHT_MS + 10}ms linear ${impact(k) - LASER_FLIGHT_MS}ms both;
      }
      @keyframes ac-laser-${k} {
        0% { opacity: 1; translate: calc(${ICON_SIZE} + 2px) ${at(y, 1)}; }
        85% { opacity: 1; translate: ${at(x, 0)} ${at(y, 1)}; }
        100% { opacity: 0; translate: ${at(x, 0)} ${at(y, 1)}; }
      }`,
  );
  // Scorches, flashes and kicks share one clock: step k begins as bolt k - 1
  // lands, the first a step before the first impact.
  const steps = LASER_HITS.length + 1;
  const clockMs =
    LASER_LEAD_MS + LASER_AT_MS[LASER_HITS.length - 1] + LASER_TAIL_MS;
  const clock = `${clockMs}ms steps(1, end) ${impact(0) - LASER_LEAD_MS}ms`;
  const stepAt = (step: number): number =>
    step === 0 ? 0 : LASER_LEAD_MS + LASER_AT_MS[step - 1];
  const share = (ms: number): number =>
    Math.round((ms * 10000) / clockMs) / 100;
  const flashes = LASER_HITS.map(
    ([x, y], k) => `
      ${share(stepAt(k + 1))}% { opacity: 1; translate: ${at(x, 5)} ${at(y, 5)}; }
      ${share(stepAt(k + 1) + FLASH_MS)}% { opacity: 0; }`,
  );
  const kicks = LASER_KICKS.map(
    ([x, y], k) => `
      ${share(stepAt(k + 1))}% { translate: ${x}px ${y}px; }
      ${share(stepAt(k + 1) + 30)}% { translate: ${x / 2}px ${y / 2}px; }
      ${share(stepAt(k + 1) + 60)}% { translate: 0 0; }`,
  );
  const scorch = pixelSvg(SCORCH, SCORCH_COLORS);
  // The fireball starts as the last bolt lands, hides the art and its
  // scorches at its peak and has burnt away to smoke over the trophy by the
  // sixth frame.
  const frames = fireballFrames().map((frame, k) =>
    k < ASH_FROM ? frame : frame.map((row) => row.replace(/R/g, 'S')),
  );
  const sheet = pixelSvg(
    [...frames[0].keys()].map((y) => frames.map((frame) => frame[y]).join('')),
    FIREBALL_COLORS,
  );
  // The last flash hands straight into the fireball.
  const boom = impact(LASER_HITS.length - 1) + FLASH_MS;
  const gone = boom + 2 * FIREBALL_FRAME_MS;
  const cleared = boom + frames.length * FIREBALL_FRAME_MS;
  const ashFade = preserveHoth ? HOTH_ASH_FADE : ASH_FADE;
  const fire = [...frames.keys()].slice(1).map((k) => {
    const ash = ashFade[k - (frames.length - ashFade.length)];
    return `${Math.round((k * 10000) / frames.length) / 100}% { ${ash === undefined ? '' : `opacity: ${ash}; `}translate: calc(${ICON_SIZE} * ${-k}) 0; }`;
  });
  return `
    ${REVEAL_FACE} {
      position: relative;
      z-index: 1;
      animation: ac-kick ${clock} both, ac-gone 1ms ${gone}ms both, ${tidy(cleared)};
    }
    ${REVEAL_FX} {
      z-index: 2;
      animation: ac-fx-life ${cleared - start}ms steps(1, end) ${start}ms forwards, ${tidy(cleared)};
    }
    ${FX_LIFE}
    ${TIDY}
    ${bolts.join('')}
    ${REVEAL_FX} i:nth-child(6) {
      z-index: 3;
      box-shadow: ${rowsSprite(FLASH, FLASH_COLORS).join(', ')};
      animation: ac-flash ${clock} both;
    }
    ${REVEAL_FX} i:nth-child(7) {
      z-index: 4;
      width: calc(${ICON_SIZE} * ${frames.length});
      height: ${ICON_SIZE};
      background: ${sheet} 0 0 / 100% 100% no-repeat;
      opacity: 0;
      animation: ac-fireball ${frames.length * FIREBALL_FRAME_MS}ms steps(1, end) ${boom}ms forwards;
    }
    ${REVEAL_FX} i:nth-child(8) {
      z-index: 1;
      width: ${ICON_SIZE};
      height: ${ICON_SIZE};
      background-image: ${LASER_HITS.map(() => scorch).join(', ')};
      background-repeat: no-repeat;
      background-position: ${LASER_HITS.map(([x, y]) => `${at(x, 10)} ${at(y, 10)}`).join(', ')};
      animation: ac-scorch ${clock} both, ac-gone 1ms ${gone}ms both;
    }
    ${layerSteps(
      'scorch',
      'background-size',
      LASER_HITS.map(() => '20px 20px'),
      steps,
      '',
      [...Array(steps + 1).keys()].map((k) =>
        k === steps ? 100 : share(stepAt(k)),
      ),
    )}
    ${REVEAL_TROPHY} {
      /* No fill once settled: a layer left under a finished scale is drawn
         resampled. */
      animation: ${preserveHoth ? '' : `ac-unseen 1ms ${gone - 1}ms backwards, `}ac-settle ${SETTLE_MS}ms ${EASE_OUT} ${boom + SETTLE_AT_FRAME * FIREBALL_FRAME_MS}ms backwards;
    }
    ${preserveHoth ? '' : '@keyframes ac-unseen { from, to { visibility: hidden; } }\n    '}@keyframes ac-gone { to { opacity: 0; } }
    @keyframes ac-fireball {
      0% { opacity: 1; translate: 0 0; }
      ${fire.join('\n')}
      100% { opacity: 0; translate: calc(${ICON_SIZE} * ${1 - frames.length}) 0; }
    }
    @keyframes ac-settle { 0% { scale: 0.9; } 55% { scale: 1.04; } 100% { scale: 1; } }
    @keyframes ac-kick { 0% { translate: 0 0; } ${kicks.join('')} }
    /* Ends hidden: without a last keyframe it returns to its own opacity and
       shows in the icon's corner through the fireball. */
    @keyframes ac-flash { 0% { opacity: 0; } ${flashes.join('')} 100% { opacity: 0; } }`;
}

// The Laser a non-celebrating platinum toast keeps (guarded by tests/toast.test.mjs).
const LASER_GAP_OLD_MS = 110;
const SETTLE_OLD_MS = 300;
function laserRevealReleased(start: number): string {
  const at = (fraction: number, half: number): string =>
    `calc(${ICON_SIZE} * ${fraction} - ${half}px)`;
  const impact = (k: number): number =>
    start + LASER_FLIGHT_MS + k * LASER_GAP_OLD_MS;
  const bolts = LASER_HITS.map(
    ([x, y], k) => `
      ${REVEAL_FX} i:nth-child(${k + 1}) {
        z-index: 2;
        box-shadow: ${LASER};
        animation: ac-laser-${k} ${LASER_FLIGHT_MS + 10}ms linear ${impact(k) - LASER_FLIGHT_MS}ms both;
      }
      @keyframes ac-laser-${k} {
        0% { opacity: 1; translate: calc(${ICON_SIZE} + 2px) ${at(y, 1)}; }
        85% { opacity: 1; translate: ${at(x, 0)} ${at(y, 1)}; }
        100% { opacity: 0; translate: ${at(x, 0)} ${at(y, 1)}; }
      }`,
  );
  // Scorches, flashes and kicks share a clock of one step per bolt, the first
  // a step before the first impact.
  const steps = LASER_HITS.length + 1;
  const clock = `${steps * LASER_GAP_OLD_MS}ms steps(1, end) ${impact(0) - LASER_GAP_OLD_MS}ms`;
  const share = (step: number, of = steps): number =>
    Math.round((step * 10000) / of) / 100;
  const flashes = LASER_HITS.map(
    ([x, y], k) => `
      ${share(k + 1)}% { opacity: 1; translate: ${at(x, 5)} ${at(y, 5)}; }
      ${share(k + 1.45)}% { opacity: 0; }`,
  );
  const kicks = KICKS.slice(0, LASER_HITS.length).map(
    ([x, y], k) => `
      ${share(k + 1)}% { translate: ${x}px ${y}px; }
      ${share(k + 1.5)}% { translate: 0 0; }`,
  );
  const scorch = pixelSvg(SCORCH, SCORCH_COLORS);
  // The fireball starts as the last bolt lands, hides the art and its
  // scorches at its peak and has burnt away to smoke over the trophy by the
  // sixth frame.
  const frames = fireballFrames();
  const sheet = pixelSvg(
    [...frames[0].keys()].map((y) => frames.map((frame) => frame[y]).join('')),
    FIREBALL_COLORS,
  );
  const boom = impact(LASER_HITS.length - 1) + LASER_FLIGHT_MS;
  const gone = boom + 2 * FIREBALL_FRAME_MS;
  const cleared = boom + frames.length * FIREBALL_FRAME_MS;
  const fire = [...frames.keys()]
    .slice(1)
    .map(
      (k) =>
        `${share(k, frames.length)}% { translate: calc(${ICON_SIZE} * ${-k}) 0; }`,
    );
  return `
    ${REVEAL_FACE} {
      position: relative;
      z-index: 1;
      animation: ac-kick ${clock} both, ac-gone 1ms ${gone}ms both;
    }
    ${REVEAL_FX} {
      z-index: 2;
      animation: ac-fx-life ${cleared - start}ms steps(1, end) ${start}ms forwards;
    }
    ${FX_LIFE}
    ${bolts.join('')}
    ${REVEAL_FX} i:nth-child(6) {
      z-index: 3;
      box-shadow: ${rowsSprite(FLASH, FLASH_COLORS).join(', ')};
      animation: ac-flash ${clock} both;
    }
    ${REVEAL_FX} i:nth-child(7) {
      z-index: 4;
      width: calc(${ICON_SIZE} * ${frames.length});
      height: ${ICON_SIZE};
      background: ${sheet} 0 0 / 100% 100% no-repeat;
      opacity: 0;
      animation: ac-fireball ${frames.length * FIREBALL_FRAME_MS}ms steps(1, end) ${boom}ms forwards;
    }
    ${REVEAL_FX} i:nth-child(8) {
      z-index: 1;
      width: ${ICON_SIZE};
      height: ${ICON_SIZE};
      background-image: ${LASER_HITS.map(() => scorch).join(', ')};
      background-repeat: no-repeat;
      background-position: ${LASER_HITS.map(([x, y]) => `${at(x, 10)} ${at(y, 10)}`).join(', ')};
      animation: ac-scorch ${clock} both, ac-gone 1ms ${gone}ms both;
    }
    ${layerSteps(
      'scorch',
      'background-size',
      LASER_HITS.map(() => '20px 20px'),
      steps,
    )}
    ${REVEAL_TROPHY} {
      /* No fill once settled: a layer left under a finished scale is drawn
         resampled. */
      animation: ac-settle ${SETTLE_OLD_MS}ms ${EASE_OUT} ${cleared}ms backwards;
    }
    @keyframes ac-gone { to { opacity: 0; } }
    @keyframes ac-fireball {
      0% { opacity: 1; translate: 0 0; }
      ${fire.join('\n')}
      100% { opacity: 0; translate: calc(${ICON_SIZE} * ${1 - frames.length}) 0; }
    }
    @keyframes ac-settle { from { scale: 0.9; } to { scale: 1; } }
    @keyframes ac-kick { 0% { translate: 0 0; } ${kicks.join('')} }
    /* Ends hidden: without a last keyframe it returns to its own opacity and
       shows in the icon's corner through the fireball. */
    @keyframes ac-flash { 0% { opacity: 0; } ${flashes.join('')} 100% { opacity: 0; } }`;
}

// Blood is the released curtain of drips (reveal_released.ts), for every tier:
// a redesign with sheets and runners was rejected by the user on sight
// (2026-12-13, "the drip effects were beautiful before").
const [BLOOD_MS] = RELEASED_REVEALS.blood;
// The released drips in a darker red, and nothing else (user, 2026-12-13:
// "just revert back to the old animation and make it darker"; shaded heads,
// glossy bulbs and wet streaks were rejected on sight). These two rules repeat
// the released backgrounds with the colour changed.
const BLOOD_DARK = '#780000';
const BLOOD_PAINT = `
    ${REVEAL_FX} i {
      background: linear-gradient(${BLOOD_DARK} 0 0) 0 0 / 100% calc(100% - 4.5px) no-repeat;
    }
    ${REVEAL_FX} i::before {
      background:
        radial-gradient(circle at 38% 32%, transparent 50%, rgb(255 255 255 / 0.5) 64%, transparent 76%),
        ${BLOOD_DARK};
    }`;

// The released curtain, with its timing corrected where it was measured: the
// swap and the fade wait for the moment the art is really covered, not for the
// end of the slowest column's crawl, and the last stretch of each pour keeps
// gathering speed instead of hanging a sliver of art at the bottom edge. Up to
// that stretch the columns' curve is the released one, split exactly.
const BLOOD_COLUMNS: Array<[number, number, number, number]> = [
  [0, 12, 0, 1950],
  [12, 14, 200, 2340],
  [26, 11, 270, 1560],
  [37, 13, 290, 2410],
  [50, 12, 450, 1760],
  [62, 11, 250, 2150],
  [73, 14, 330, 2250],
  [87, 13, 410, 2010],
];
const BLOOD_BULB_PX = 9;
const BLOOD_REST_MS = 300;
const BLOOD_FADE_MS = 600;
const BLOOD_POUR: [number, number, number, number] = [0.34, 0.03, 0.76, 0.94];
// Where the released curve is left (its parameter) and how fast the last
// stretch runs against the column's average.
const BLOOD_BRANCH = 0.62;
const BLOOD_TAIL_SPEED = 1.8;
const HOTH_BLOOD_COVER_ICON_PX = 80;
const BLOOD_COVER_FRAME_MS = 17;

type Bezier4 = [number, number, number, number];

// The point and slope of a cubic-bezier easing at its parameter u.
function bezierAt(
  [x1, y1, x2, y2]: Bezier4,
  u: number,
): {x: number; y: number; slope: number} {
  const mix = (a: number, b: number, t: number): number =>
    3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  const x = mix(x1, x2, u);
  const y = mix(y1, y2, u);
  const e = 1e-5;
  const slope =
    (mix(y1, y2, u + e) - mix(y1, y2, u - e)) /
    (mix(x1, x2, u + e) - mix(x1, x2, u - e));
  return {x, y, slope};
}

// The part of an easing before parameter u, rescaled to a whole easing: the
// same curve, so the columns keep the released pour up to here.
function bezierHead([x1, y1, x2, y2]: Bezier4, u: number): Bezier4 {
  const lerp = (a: number, b: number): number => a + (b - a) * u;
  const [ax, ay] = [lerp(0, x1), lerp(0, y1)];
  const [bx, by] = [lerp(x1, x2), lerp(y1, y2)];
  const [dx, dy] = [lerp(ax, bx), lerp(ay, by)];
  const end = bezierAt([x1, y1, x2, y2], u);
  return [ax / end.x, ay / end.y, dx / end.x, dy / end.y].map(
    (v) => Math.round(v * 1e4) / 1e4,
  ) as Bezier4;
}

// Progress (0-1) of a column's travel at time x (0-1) of its own run.
function bloodProgress(
  x: number,
  branch: ReturnType<typeof bloodBranch>,
): number {
  const solve = (curve: Bezier4, target: number): number => {
    let low = 0;
    let high = 1;
    for (let i = 0; i < 40; i++) {
      const mid = (low + high) / 2;
      if (bezierAt(curve, mid).x < target) {
        low = mid;
      } else {
        high = mid;
      }
    }
    return bezierAt(curve, (low + high) / 2).y;
  };
  if (x <= branch.xb / branch.xe) {
    const end = bezierAt(BLOOD_POUR, BLOOD_BRANCH);
    return solve(branch.head, (x * branch.xe) / branch.xb) * end.y;
  }
  const t = (x * branch.xe - branch.xb) / (branch.xe - branch.xb);
  return branch.yb + solve(branch.tail, t) * (1 - branch.yb);
}

function bloodBranch(): {
  head: Bezier4;
  tail: Bezier4;
  xb: number;
  yb: number;
  xe: number;
} {
  const {x: xb, y: yb, slope} = bezierAt(BLOOD_POUR, BLOOD_BRANCH);
  const xe = xb + (1 - yb) / BLOOD_TAIL_SPEED;
  const start = slope / BLOOD_TAIL_SPEED;
  const tail: Bezier4 = [
    0.33,
    Math.round(0.33 * start * 1e4) / 1e4,
    0.67,
    Math.round((1 - 0.33 * 1.2) * 1e4) / 1e4,
  ];
  return {head: bezierHead(BLOOD_POUR, BLOOD_BRANCH), tail, xb, yb, xe};
}

interface RevealOptions {
  preserveHoth?: boolean;
  iconSize?: number;
}

function bloodTimeline(
  start: number,
  durationMs: number,
  {preserveHoth = false, iconSize = 48}: RevealOptions,
) {
  const branch = bloodBranch();
  // The bulb's lowest point is the front: it has left an icon of this height
  // when the column has travelled all but a bulb's height of its own.
  const height = preserveHoth ? HOTH_BLOOD_COVER_ICON_PX : iconSize;
  const front = 1 - BLOOD_BULB_PX / (height + BLOOD_BULB_PX);
  let low = 0;
  let high = 1;
  for (let i = 0; i < 30; i++) {
    const mid = (low + high) / 2;
    if (bloodProgress(mid, branch) < front) {
      low = mid;
    } else {
      high = mid;
    }
  }
  const frontAt = (low + high) / 2;
  const cap = durationMs - BLOOD_REST_MS;
  const lastFront = Math.max(
    ...BLOOD_COLUMNS.map(([, , at, run]) => at + run * branch.xe * frontAt),
  );
  // On short holds, compress the pour and fade after the entrance. Scaling
  // the start as well sent the first drops across still-moving artwork.
  const scale = preserveHoth
    ? Math.min(1, cap / (start + BLOOD_MS))
    : Math.min(
        1,
        Math.max(0, cap - start - BLOOD_COVER_FRAME_MS) /
          (lastFront + BLOOD_FADE_MS),
      );
  const ms = (value: number): number => Math.floor(value * scale);
  const columns = BLOOD_COLUMNS.map(([, , at, run]) => ({
    from: preserveHoth ? ms(start + at) : start + ms(at),
    run: Math.max(1, ms(run * branch.xe)),
  }));
  // One frame past the last front's exit.
  const covered = Math.ceil(
    Math.max(...columns.map(({from, run}) => from + run * frontAt)) +
      BLOOD_COVER_FRAME_MS,
  );
  return {branch, columns, covered, fade: Math.max(1, ms(BLOOD_FADE_MS))};
}

function bloodTimed(
  start: number,
  durationMs: number,
  options: RevealOptions,
): string {
  const {branch, columns, covered, fade} = bloodTimeline(
    start, durationMs, options,
  );
  const rules = columns.map(
    ({from, run}, n) => `
      ${REVEAL_FX} i:nth-child(${n + 1}) {
        left: ${BLOOD_COLUMNS[n][0]}%;
        width: calc(${BLOOD_COLUMNS[n][1]}% + 1px);
        animation: ac-blood-pour ${run}ms linear ${from}ms both;
      }`,
  );
  const hold = (1 - branch.yb) * 100;
  return `
    ${REVEAL_TROPHY} {
      animation: ac-fade-in ${covered}ms steps(1, end) backwards;
    }
    ${REVEAL_FX} {
      animation:
        ac-fx-life ${fade}ms cubic-bezier(0.25, 0.1, 0.25, 1) ${covered}ms both,
        ${tidy(covered + fade)};
    }
    ${FX_LIFE}
    ${TIDY}
    ${REVEAL_FX} i {
      height: calc(100% + ${BLOOD_BULB_PX}px);
      background: linear-gradient(${BLOOD_DARK} 0 0) 0 0 / 100% calc(100% - ${BLOOD_BULB_PX / 2}px) no-repeat;
    }
    ${REVEAL_FX} i::before {
      content: "";
      position: absolute;
      left: -15%;
      bottom: 0;
      width: 130%;
      height: ${BLOOD_BULB_PX}px;
      border-radius: 50%;
      background:
        radial-gradient(circle at 38% 32%, transparent 50%, rgb(255 255 255 / 0.5) 64%, transparent 76%),
        ${BLOOD_DARK};
    }
    ${rules.join('')}
    @keyframes ac-blood-pour {
      0% { translate: 0 -100%; animation-timing-function: cubic-bezier(${branch.head.join(', ')}); }
      ${Math.round((branch.xb / branch.xe) * 1e4) / 100}% { translate: 0 -${Math.round(hold * 100) / 100}%; animation-timing-function: cubic-bezier(${branch.tail.join(', ')}); }
      100% { translate: 0 0; }
    }`;
}

type AnimatedReveal = Exclude<TrophyReveal, 'off' | 'trophy'>;

function revealLength(
  style: AnimatedReveal,
  released: boolean,
  preserveHoth = false,
): number {
  switch (style) {
    case 'spin':
      return released ? RELEASED_REVEALS.spin[0] : SPIN_MS;
    case 'pixels':
      return released || preserveHoth ? EAT_STEPS * EAT_MS : EAT_TOTAL_MS;
    case 'bullets':
      return released || preserveHoth ? LEGACY_LASER_MS : LASER_MS;
    case 'blood':
      return BLOOD_MS;
  }
}

function fullReveal(
  style: AnimatedReveal,
  start: number,
  durationMs: number,
  released: boolean,
  options: RevealOptions,
): string {
  const {preserveHoth = false} = options;
  switch (style) {
    case 'spin':
      return released ? RELEASED_REVEALS.spin[1](start, durationMs) : spinReveal(start);
    case 'pixels':
      return released ? pixelsRevealReleased(start) : pixelsReveal(start, preserveHoth);
    case 'bullets':
      return released ? laserRevealReleased(start) : laserReveal(start, preserveHoth);
    case 'blood':
      return released
        ? RELEASED_REVEALS.blood[1](start, durationMs)
        : bloodTimed(start, durationMs, options) + BLOOD_PAINT;
  }
}

// Centred in the display time so the icon and the trophy each show for about
// half of it, but never before the entrance has settled, and on a long toast
// no later than LATEST_REVEAL_MS.
function revealStart(length: number, durationMs: number): number {
  return Math.min(
    LATEST_REVEAL_MS,
    Math.max(EARLIEST_REVEAL_MS, Math.round((durationMs - length) / 2)),
  );
}

/** Time from arrival through the reveal's last visible motion. */
export function revealSettledMs(
  style: TrophyReveal,
  durationMs: number,
  released = false,
  options: RevealOptions = {},
  reducedMotion = false,
): number {
  if (style === 'off' || style === 'trophy') return 0;
  if (reducedMotion) return revealStart(300, durationMs) + 300;
  const length = revealLength(style, released, options.preserveHoth);
  const start = revealStart(length, durationMs);
  if (style === 'blood') {
    if (released) return Math.min(start + length, durationMs - BLOOD_REST_MS);
    const {covered, fade} = bloodTimeline(start, durationMs, options);
    return covered + fade;
  }
  if (options.preserveHoth && !released) {
    if (style === 'pixels') return start + EAT_TOTAL_MS;
    if (style === 'bullets') return start + LASER_MS;
  }
  return start + length;
}

/**
 * Returns the CSS that turns the icon into its tier trophy. The trophy covers
 * the icon at rest, so every mode ends on it; Blood paces itself to end
 * within `durationMs`, the toast's display time. `released` gives the reveals
 * a platinum toast keeps.
 */
export function revealCss(
  style: TrophyReveal,
  durationMs: number,
  released = false,
  options: RevealOptions = {},
): MotionParts {
  // With the trophy alone, the trophy simply covers the icon from the start.
  if (style === 'off' || style === 'trophy') {
    return {always: '', full: '', reduced: ''};
  }
  const length = revealLength(style, released, options.preserveHoth);
  const startOf = (ms: number): number => revealStart(ms, durationMs);
  return {
    always: `
      .ac-reveal { --ac-icon-size: 48px; }
      .ac-reveal.ac-compact { --ac-icon-size: 40px; }
      .ac-reveal-fx {
        position: absolute;
        left: 0;
        top: 0;
        width: var(--ac-icon-size);
        height: var(--ac-icon-size);
        border-radius: inherit;
        overflow: hidden;
        opacity: 0;
        pointer-events: none;
      }
      .ac-reveal-fx i { position: absolute; left: 0; top: 0; width: 0; height: 0; }`,
    full: fullReveal(style, startOf(length), durationMs, released, options),
    reduced: `${REVEAL_TROPHY} { animation: ac-fade-in 300ms ease-out ${startOf(300)}ms both; }`,
  };
}
