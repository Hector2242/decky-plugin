/**
 * @fileoverview The entrances and exits as released in 1.2.0, kept as they
 * were for the platinum celebration: its toast enters and leaves exactly as it
 * did when the celebration was signed off, whatever motion.ts does since.
 * Change nothing here without the user's word.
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
// Unfold's disc around the icon; --ac-disc-x/-y/-r follow the compact or a
// custom layout.
const DISC_CLIP =
  'inset(calc(var(--ac-disc-y) - var(--ac-disc-r)) calc(100% - var(--ac-disc-x) - var(--ac-disc-r)) calc(100% - var(--ac-disc-y) - var(--ac-disc-r)) calc(var(--ac-disc-x) - var(--ac-disc-r)) round var(--ac-disc-r))';
// Negative insets keep the glow inside the clip.
const OPEN_CLIP = 'inset(-48px round var(--ac-radius))';
// Moves the card so its icon disc sits at the card's centre.
const DISC_AT_CENTER = 'calc(50% - var(--ac-disc-x))';
const TEXT_RISE =
  'ac-text-rise 420ms cubic-bezier(0.2, 0.8, 0.2, 1) 700ms both';
// Retro keeps the icon and text hidden until its box has opened.
const RETRO_MS = 420;
const RETRO_SHOW = `ac-retro-show ${RETRO_MS}ms steps(1, end) both`;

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
          ac-text-out 140ms ${ACCELERATE} ${AT_EXIT} forwards;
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
    exit: `ac-out-drop 280ms ${ACCELERATE}`,
    exitRules: `
      @keyframes ac-out-drop {
        to {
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
        from { translate: calc(var(--ac-dx) * 115%) calc(var(--ac-dy) * 115%); }
        to   { translate: 0 0; }
      }`,
    exit: `ac-out-slide 320ms ${ACCELERATE_HARD}`,
    exitRules: `
      @keyframes ac-out-slide {
        to {
          transform: translate(calc(var(--ac-dx) * 115%), calc(var(--ac-dy) * 115%));
        }
      }`,
  },
  pop: {
    card: [
      'ac-fade-in 140ms ease-out both',
      `ac-in-pop ${SPRING.pop.durationMs}ms ${SPRING.pop.easing} both`,
    ],
    enter: '@keyframes ac-in-pop { from { scale: 0.5; } to { scale: 1; } }',
    exit: `ac-out-pop 220ms ${ACCELERATE}`,
    exitRules: `
      @keyframes ac-out-pop {
        to { transform: scale(0.82); opacity: 0; }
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
    exit: 'ac-out-bounce 420ms',
    exitRules: `
      @keyframes ac-out-bounce {
        0% { transform: none; animation-timing-function: ${DECELERATE}; }
        30% {
          transform: translateY(calc(var(--ac-fall) * -0.35 * var(--ac-side)))
            scale(1.02, 0.98);
          animation-timing-function: ${ACCELERATE_HARD};
        }
        100% {
          transform: translateY(calc(var(--ac-fall) * var(--ac-side)));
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
    exit: `ac-out-fade 320ms ${ACCELERATE}`,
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
    exit: `ac-out-flip 340ms ${ACCELERATE_HARD}`,
    exitRoot: 'transform-origin: 50% calc(50% - 50% * var(--ac-side));',
    exitRules: `
      @keyframes ac-out-flip {
        to {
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
        0%   { scale: 0.04 0.06; animation-timing-function: steps(4, end); }
        45%  { scale: 1 0.06; animation-timing-function: steps(4, end); }
        100% { scale: 1 1; }
      }
      @keyframes ac-retro-show { from { opacity: 0; } to { opacity: 1; } }`,
    exit: 'ac-out-retro 300ms',
    exitRules: `
      ${LIVE_TOAST} .ac-in-retro .ac-icon, ${LIVE_TOAST} .ac-in-retro .ac-text {
        animation: ${RETRO_SHOW}, ac-retro-clear 1ms ${AT_EXIT} forwards;
      }
      @keyframes ac-retro-clear { to { opacity: 0; } }
      @keyframes ac-out-retro {
        0% {
          transform: scale(1, 1);
          animation-timing-function: steps(3, end);
        }
        55% {
          transform: scale(1, 0.06);
          animation-timing-function: steps(3, end);
        }
        99%  { transform: scale(0.04, 0.06); opacity: 1; }
        100% { transform: scale(0.04, 0.06); opacity: 0; }
      }`,
  },
};

const PLAIN_EXIT = 'ac-out 300ms ease-in';
const PLAIN_EXIT_KEYFRAMES = `
  @keyframes ac-out {
    to {
      opacity: 0;
      transform: translate(calc(var(--ac-dx) * 20px), calc(var(--ac-dy) * 20px));
    }
  }`;

/** The released entrances and exits. */
export const RELEASED_MOTION: MotionSet = {
  entrances: ENTRANCES,
  plainExit: PLAIN_EXIT,
  plainExitKeyframes: PLAIN_EXIT_KEYFRAMES,
};
