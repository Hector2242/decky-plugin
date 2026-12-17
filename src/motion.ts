/**
 * @fileoverview Entrance and exit animations. Springs use Motion's maths,
 * precomputed into CSS `linear()` easings.
 */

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
  slide: spring({visualDuration: 0.45, bounce: 0.12}),
  drop: spring({visualDuration: 0.5, bounce: 0.22}),
  flip: spring({visualDuration: 0.5, bounce: 0.3}),
};

const LIVE_TOAST = '.ac-toast:not(.ac-preview)';
const AT_EXIT = 'var(--toast-duration, 6000ms)';
const ACCELERATE = 'cubic-bezier(0.4, 0, 1, 1)';
const ACCELERATE_HARD = 'cubic-bezier(0.55, 0, 1, 0.45)';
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
  'ac-text-rise 420ms cubic-bezier(0.2, 0.8, 0.2, 1) 700ms backwards';
// Retro moves in steps of 33.3ms: two frames at 60 Hz, three at 90 Hz, so
// every step is held equally long on both Decks.
const RETRO_STEP_MS = 100 / 3;
const RETRO_ACROSS = 6;
const RETRO_DOWN = 7;
const RETRO_MS = Math.round((RETRO_ACROSS + RETRO_DOWN) * RETRO_STEP_MS);
const RETRO_TURN =
  Math.round((RETRO_ACROSS / (RETRO_ACROSS + RETRO_DOWN)) * 1000) / 10;
const RETRO_CLEAR_MS = Math.round(3 * RETRO_STEP_MS);
// Retro keeps the icon and text hidden until its box has opened.
const RETRO_SHOW = `ac-retro-show ${RETRO_MS}ms steps(1, end) backwards`;

// Vertical travel (--ac-fall) goes toward the nearest screen edge and stays
// inside the toast window: a centred card has ~21px on either side, a compact
// one ~8px. --ac-side is -1 at the top and 1 at the bottom; --ac-dx/--ac-dy
// point from the card to the edge it slides in from.
const ENTRANCES: Record<EntranceStyle, EntranceMotion> = {
  // Xbox One: the icon disc pops in at the centre with two ripples, then rides
  // to the left end while the pill grows out of it; the exit runs it back.
  unfold: {
    card: ['ac-in-unfold 1100ms both'],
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
        animation: ac-ripple 600ms ease-out both;
      }
      .ac-compact .ac-in-unfold .ac-icon::before,
      .ac-compact .ac-in-unfold .ac-icon::after { inset: -6px; }
      .ac-in-unfold .ac-icon::after {
        background: rgb(var(--ac-accent-rgb) / 0.35);
        animation-delay: 100ms;
      }
      @keyframes ac-in-unfold {
        0% {
          opacity: 0;
          scale: 0.1;
          translate: ${DISC_AT_CENTER} 0;
          clip-path: ${DISC_CLIP};
          animation-timing-function: ${DECELERATE};
        }
        9%  { opacity: 1; }
        15% { scale: 1.1; animation-timing-function: ease-in-out; }
        21% { scale: 1; }
        28% {
          translate: ${DISC_AT_CENTER} 0;
          clip-path: ${DISC_CLIP};
          animation-timing-function: cubic-bezier(0.65, 0, 0.35, 1);
        }
        80%, 100% {
          opacity: 1;
          scale: 1;
          translate: 0 0;
          clip-path: ${OPEN_CLIP};
        }
      }
      @keyframes ac-ripple {
        0%   { opacity: 0; scale: 0.1; }
        30%  { opacity: 1; }
        80%  { opacity: 0.8; scale: 1; }
        100% { opacity: 0; scale: 1; }
      }
      @keyframes ac-text-rise {
        from { opacity: 0; transform: translateY(14px); }
      }`,
    exit: 'ac-out-unfold 460ms',
    exitRoot: 'transform-origin: var(--ac-disc-x) var(--ac-disc-y);',
    exitRules: `
      ${LIVE_TOAST} .ac-in-unfold .ac-text {
        animation:
          ${TEXT_RISE},
          ac-text-out 200ms ${ACCELERATE} calc(${AT_EXIT} - 120ms) forwards;
      }
      @keyframes ac-text-out {
        to { opacity: 0; transform: translateY(-12px); }
      }
      @keyframes ac-out-unfold {
        0% {
          clip-path: ${OPEN_CLIP};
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
    card: [
      'ac-fade-in 200ms ease-out both',
      `ac-in-drop ${SPRING.drop.durationMs}ms ${SPRING.drop.easing} both`,
    ],
    enter: `
      .ac-toast:not(.ac-gold):not(.ac-platinum) .ac-in-drop .ac-ring {
        opacity: 1;
        --ac-ring-light: conic-gradient(from 0deg, transparent 0 62%, rgb(255 255 255 / 0.85) 82%, transparent 100%);
      }
      .ac-toast:not(.ac-gold):not(.ac-platinum) .ac-in-drop .ac-ring::before {
        animation: ac-spin-once 1.1s ease-out 350ms both;
      }
      @keyframes ac-in-drop {
        from { translate: 0 calc(var(--ac-fall) * var(--ac-side)); }
        to   { translate: 0 0; }
      }
      @keyframes ac-spin-once {
        from { transform: rotate(0turn); opacity: 1; }
        to   { transform: rotate(1turn); opacity: 0; }
      }`,
    exit: 'ac-out-drop 400ms',
    exitRules: `
      @keyframes ac-out-drop {
        0% {
          transform: translateY(0);
          opacity: 1;
          animation-timing-function: cubic-bezier(0.45, 0, 0.85, 0.6);
        }
        ${FADE_FROM(40, 0.85)}
        100% {
          transform: translateY(calc(var(--ac-fall) * var(--ac-side)));
          opacity: 0;
        }
      }`,
  },
  slide: {
    card: [
      'ac-fade-in 180ms ease-out both',
      `ac-in-slide ${SPRING.slide.durationMs}ms ${SPRING.slide.easing} both`,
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
          animation-timing-function: ${ACCELERATE_HARD};
        }
        60% { opacity: var(--ac-slide-mid, 1); animation-timing-function: linear; }
        100% {
          transform: translate(calc(var(--ac-dx) * 115%), calc(var(--ac-dy) * var(--ac-fall)));
          opacity: var(--ac-slide-end, 1);
        }
      }`,
  },
  pop: {
    card: ['ac-fade-in 90ms ease-out both', 'ac-in-pop 340ms both'],
    enter: `
      @keyframes ac-in-pop {
        0%   { scale: 0.6; animation-timing-function: cubic-bezier(0.3, 0.45, 0.5, 1); }
        44%  { scale: 1.06; animation-timing-function: cubic-bezier(0.4, 0, 0.35, 1); }
        94%, 100% { scale: 1; }
      }`,
    exit: 'ac-out-pop 320ms',
    exitRules: `
      @keyframes ac-out-pop {
        0% { transform: scale(1); opacity: 1; animation-timing-function: ${GATHER}; }
        24% {
          transform: scale(1.03);
          opacity: 1;
          animation-timing-function: cubic-bezier(0.45, 0, 0.9, 0.6);
        }
        ${FADE_FROM(66, 0.6)}
        100% { transform: scale(0.84); opacity: 0; }
      }`,
  },
  // Gravity toward the nearest screen edge: two decaying bounces with squash
  // and stretch; the exit hops away from the edge, then falls toward it.
  bounce: {
    card: ['ac-in-bounce 900ms both'],
    enter: `
      .ac-in-bounce { transform-origin: 50% calc(50% - 50% * var(--ac-side)); }
      @keyframes ac-in-bounce {
        0% {
          opacity: 0;
          translate: 0 calc(var(--ac-fall) * var(--ac-side));
          scale: 0.98 1.02;
          animation-timing-function: ${ACCELERATE_HARD};
        }
        8% { opacity: 1; }
        28% {
          translate: 0 0;
          scale: 1.06 0.9;
          animation-timing-function: ${DECELERATE};
        }
        44% {
          translate: 0 calc(var(--ac-fall) * 0.35 * var(--ac-side));
          scale: 0.98 1.03;
          animation-timing-function: ${ACCELERATE_HARD};
        }
        60% {
          translate: 0 0;
          scale: 1.03 0.95;
          animation-timing-function: ${DECELERATE};
        }
        70% {
          translate: 0 calc(var(--ac-fall) * 0.12 * var(--ac-side));
          scale: 1 1;
          animation-timing-function: ${ACCELERATE_HARD};
        }
        78%  { translate: 0 0; scale: 1.01 0.98; }
        100% { opacity: 1; translate: 0 0; scale: 1 1; }
      }`,
    exit: 'ac-out-bounce 460ms',
    exitRules: `
      @keyframes ac-out-bounce {
        0% {
          transform: none;
          opacity: 1;
          animation-timing-function: ${DECELERATE};
        }
        30% {
          transform: translateY(calc(var(--ac-fall) * -0.35 * var(--ac-side)))
            scale(1.02, 0.98);
          animation-timing-function: ${ACCELERATE_HARD};
        }
        52% { opacity: 1; animation-timing-function: cubic-bezier(0.4, 0, 0.9, 0.7); }
        100% {
          transform: translateY(calc(var(--ac-fall) * var(--ac-side)))
            scale(0.98, 1.03);
          opacity: 0;
        }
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
      'ac-fade-in 160ms ease-out both',
      `ac-in-flip ${SPRING.flip.durationMs}ms ${SPRING.flip.easing} both`,
    ],
    enter: `
      .ac-in-flip { transform-origin: 50% calc(50% + 50% * var(--ac-side)); }
      @keyframes ac-in-flip {
        from { transform: perspective(700px) rotateX(calc(var(--ac-side) * 100deg)); }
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
          animation-timing-function: cubic-bezier(0.35, 0, 0.8, 0.75);
        }
        ${FADE_FROM(45, 1)}
        94% { opacity: 0; }
        100% {
          transform: perspective(700px) rotateX(calc(var(--ac-side) * -95deg));
          opacity: 0;
        }
      }`,
  },
  // 16-bit text box: opens from a dot to a line to full height in hard steps,
  // content after.
  retro: {
    card: [`ac-in-retro ${RETRO_MS}ms both`],
    enter: `
      .ac-in-retro .ac-icon, .ac-in-retro .ac-text { animation: ${RETRO_SHOW}; }
      @keyframes ac-in-retro {
        0% {
          scale: 0.04 0.06;
          animation-timing-function: steps(${RETRO_ACROSS}, end);
        }
        ${RETRO_TURN}% {
          scale: 1 0.06;
          animation-timing-function: steps(${RETRO_DOWN}, end);
        }
        100% { scale: 1 1; }
      }
      @keyframes ac-retro-show { from { opacity: 0; } to { opacity: 1; } }`,
    exit: `ac-out-retro ${RETRO_MS}ms`,
    exitRules: `
      ${LIVE_TOAST} .ac-in-retro .ac-icon, ${LIVE_TOAST} .ac-in-retro .ac-text {
        animation:
          ${RETRO_SHOW},
          ac-retro-clear ${RETRO_CLEAR_MS}ms steps(3, end) calc(${AT_EXIT} - ${RETRO_CLEAR_MS}ms) forwards;
      }
      @keyframes ac-retro-clear { to { opacity: 0; } }
      @keyframes ac-out-retro {
        0% {
          transform: scale(1, 1);
          animation-timing-function: steps(${RETRO_DOWN}, end);
        }
        ${100 - RETRO_TURN}% {
          transform: scale(1, 0.06);
          animation-timing-function: steps(${RETRO_ACROSS}, end);
        }
        99%  { transform: scale(0.04, 0.06); opacity: 1; }
        100% { transform: scale(0.04, 0.06); opacity: 0; }
      }`,
  },
};

const PLAIN_EXIT = 'ac-out 360ms cubic-bezier(0.4, 0, 0.6, 1)';
const PLAIN_EXIT_KEYFRAMES = `
  @keyframes ac-out {
    to {
      opacity: 0;
      transform: translate(calc(var(--ac-dx) * 20px), calc(var(--ac-dy) * var(--ac-fall)));
    }
  }`;

/**
 * Cycles of a short loop that one iteration of its animation holds. Every
 * restart of a looping CSS animation wakes the main thread: React listens for
 * animationiteration, so Chrome stops by for each one, and a scene of short
 * loops kept it busy on most frames.
 */
export const LOOP_CYCLES = 8;

/**
 * Keyframes that run a loop's frames (percent, declarations) LOOP_CYCLES times
 * over; its animation lasts LOOP_CYCLES times one cycle.
 */
export function cycled(frames: Array<[number, string]>): string {
  return [...Array(LOOP_CYCLES).keys()]
    .flatMap((n) =>
      frames.map(
        ([at, body]) => `${(n * 100 + at) / LOOP_CYCLES}% { ${body} }`,
      ),
    )
    .join('\n');
}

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

/**
 * Returns the CSS for an entrance (or none) and its matching exit, from
 * `motion`: today's, or the released set a platinum celebration keeps.
 */
export function motionCss(
  style: EntranceStyle | null,
  motion: MotionSet = MOTION,
): MotionParts {
  const entrance = style ? motion.entrances[style] : null;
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
// next beat; the trophy is the same turn half a revolution behind.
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
    ${REVEAL_FACE}, ${REVEAL_TROPHY} { backface-visibility: hidden; }
    ${REVEAL_FACE} { animation: ac-face-out-180 ${timing} forwards; }
    ${REVEAL_TROPHY} { animation: ac-face-in-180 ${timing} backwards; }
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

function pixelsReveal(start: number): string {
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
const ASH_FADE = [0.6, 0.3];
const SETTLE_MS = 340;
// From the first bolt until the trophy has settled. The volley is within
// 30 ms of the released one, so this stays that length and the reveal keeps
// its start.
const LASER_MS =
  2 * LASER_FLIGHT_MS +
  4 * 110 +
  fireballFrames().length * FIREBALL_FRAME_MS +
  300;

function laserReveal(start: number): string {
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
  const kicks = KICKS.slice(0, LASER_HITS.length).map(
    ([x, y], k) => `
      ${share(stepAt(k + 1))}% { translate: ${x}px ${y}px; }
      ${share(stepAt(k + 1) + 55)}% { translate: 0 0; }`,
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
  // The last flash hands straight into the fireball.
  const boom = impact(LASER_HITS.length - 1) + FLASH_MS;
  const gone = boom + 2 * FIREBALL_FRAME_MS;
  const cleared = boom + frames.length * FIREBALL_FRAME_MS;
  const fire = [...frames.keys()].slice(1).map((k) => {
    const ash = ASH_FADE[k - (frames.length - ASH_FADE.length)];
    return `${Math.round((k * 10000) / frames.length) / 100}% { ${ash === undefined ? '' : `opacity: ${ash}; `}translate: calc(${ICON_SIZE} * ${-k}) 0; }`;
  });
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
      '',
      [...Array(steps + 1).keys()].map((k) =>
        k === steps ? 100 : share(stepAt(k)),
      ),
    )}
    ${REVEAL_TROPHY} {
      /* No fill once settled: a layer left under a finished scale is drawn
         resampled. */
      animation: ac-settle ${SETTLE_MS}ms ${EASE_OUT} ${cleared}ms backwards;
    }
    @keyframes ac-gone { to { opacity: 0; } }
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
const [BLOOD_MS, bloodReveal] = RELEASED_REVEALS.blood;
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

// Each reveal's length (ms, from its start until the trophy is at rest) and
// its CSS for a start time and the toast's display time.
const REVEALS: Record<
  Exclude<TrophyReveal, 'off' | 'trophy'>,
  [number, (start: number, durationMs: number, released: boolean) => string]
> = {
  spin: [SPIN_MS, spinReveal],
  pixels: [EAT_STEPS * EAT_MS, pixelsReveal],
  bullets: [
    LASER_MS,
    (start, ...rest) =>
      rest[1] ? laserRevealReleased(start) : laserReveal(start),
  ],
  blood: [BLOOD_MS, bloodReveal],
};

// Centred in the display time so the icon and the trophy each show for about
// half of it, but never before the entrance has settled, and on a long toast
// no later than LATEST_REVEAL_MS.
function revealStart(length: number, durationMs: number): number {
  return Math.min(
    LATEST_REVEAL_MS,
    Math.max(EARLIEST_REVEAL_MS, Math.round((durationMs - length) / 2)),
  );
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
): MotionParts {
  // With the trophy alone, the trophy simply covers the icon from the start.
  if (style === 'off' || style === 'trophy') {
    return {always: '', full: '', reduced: ''};
  }
  // A platinum toast keeps the Spin and Blood it was signed off with.
  const [length, css] =
    released && (style === 'spin' || style === 'blood')
      ? RELEASED_REVEALS[style]
      : REVEALS[style];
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
    full:
      css(startOf(length), durationMs, released) +
      (style === 'blood' && !released ? BLOOD_PAINT : ''),
    reduced: `${REVEAL_TROPHY} { animation: ac-fade-in 300ms ease-out ${startOf(300)}ms both; }`,
  };
}
