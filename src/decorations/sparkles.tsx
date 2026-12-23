/**
 * @fileoverview Sparkles, refined: the same ten stars, places, sizes, periods
 * and delays as `smooth.tsx` (which a platinum toast keeps), with a spin that
 * goes one way. The released one turned forward while it opened and back while
 * it faded, and stood still at both of its keyframes.
 */

import {type MotionParts, LOOP_CYCLES, cycled} from '../motion';
import type {Theme} from './index';
import {sparkles as released} from './smooth';

// One way round over a whole cycle, easing in and out only while the star is
// not on show; its scale and opacity keep the released keyframes.
const SPIN_DEG = 55;
// Just before the cycle ends the spin is complete; the next cycle's first
// keyframe turns it back to 0 while the star is invisible.
const SPIN_END = 99.95;

function css(): MotionParts {
  const base = released.css();
  return {
    ...base,
    always: `${base.always}
      .ac-decoration .ac-sparkle-1 { left: 5%; top: 9%; }
      .ac-decoration .ac-sparkle-7 { left: 92%; top: 48%; }
      .ac-decoration .ac-sparkle-9 { left: 85%; top: 78%; }
      .ac-decoration .ac-sparkle { background: radial-gradient(white 5%, var(--ac-accent) 46%); box-shadow: none; }
      .ac-decoration .ac-sparkle:is(.ac-sparkle-3,.ac-sparkle-5,.ac-sparkle-6) { background: rgb(var(--ac-accent-rgb) / .45); }`,
    full: `
      .ac-sparkle {
        animation: ac-sparkle calc(var(--ac-loop) * ${LOOP_CYCLES}) ease-in-out infinite;
      }
      @keyframes ac-sparkle {
        ${cycled([
          [0, 'opacity: 0; scale: 0.2; rotate: 0deg;'],
          [35, 'opacity: 1; scale: 1;'],
          [65, 'opacity: 0.85; scale: 0.9;'],
          [SPIN_END, `opacity: 0; scale: 0.2; rotate: ${SPIN_DEG}deg;`],
        ])}
        100% { opacity: 0; scale: 0.2; rotate: 0deg; }
      }`,
  };
}

/** Accent-colored sparkles that twinkle over the card, spinning one way. */
export const sparklesRefined: Theme = {Layer: released.Layer, css};
