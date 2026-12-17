/**
 * @fileoverview The entrances and exits as they were on 2026-12-16, kept for
 * a platinum toast that does not celebrate (reveal off, compact window):
 * platinum is signed off, so the refinements motion.ts gets since then never
 * reach it. A celebrating toast keeps the older released set
 * (motion_released.ts). Change nothing here without the user's word.
 */

import {type EntranceMotion, type MotionSet, spring} from './motion';
import type {EntranceStyle} from './settings';

const SPRING = {
  slide: spring({visualDuration: 0.45, bounce: 0.12}),
  drop: spring({visualDuration: 0.5, bounce: 0.22}),
  pop: spring({visualDuration: 0.35, bounce: 0.5}),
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
        34% {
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
    card: [
      'ac-fade-in 140ms ease-out both',
      `ac-in-pop ${SPRING.pop.durationMs}ms ${SPRING.pop.easing} both`,
    ],
    enter: '@keyframes ac-in-pop { from { scale: 0.5; } to { scale: 1; } }',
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
    card: ['ac-in-bounce 950ms both'],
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
        34% {
          translate: 0 0;
          scale: 1.06 0.9;
          animation-timing-function: ${DECELERATE};
        }
        52% {
          translate: 0 calc(var(--ac-fall) * 0.35 * var(--ac-side));
          scale: 0.98 1.03;
          animation-timing-function: ${ACCELERATE_HARD};
        }
        68% {
          translate: 0 0;
          scale: 1.03 0.95;
          animation-timing-function: ${DECELERATE};
        }
        80% {
          translate: 0 calc(var(--ac-fall) * 0.12 * var(--ac-side));
          scale: 1 1;
          animation-timing-function: ${ACCELERATE_HARD};
        }
        90%  { translate: 0 0; scale: 1.01 0.98; }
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
    card: [`ac-in-fade 520ms ${EASE_OUT} both`],
    enter: `
      @keyframes ac-in-fade {
        from { opacity: 0; filter: blur(10px); scale: 1.05; }
        to   { opacity: 1; filter: none; scale: 1; }
      }`,
    exit: 'ac-out-fade 420ms cubic-bezier(0.4, 0, 0.6, 1)',
    exitRules: `
      @keyframes ac-out-fade {
        to { opacity: 0; filter: blur(8px); transform: scale(0.97); }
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

/** The entrances and exits a platinum toast keeps when it does not celebrate. */
export const PLATINUM_MOTION: MotionSet = {
  entrances: ENTRANCES,
  plainExit: PLAIN_EXIT,
  plainExitKeyframes: PLAIN_EXIT_KEYFRAMES,
};
