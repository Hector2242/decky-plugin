/**
 * @fileoverview Registry of toast decorations. Each decoration is a file
 * exporting a Theme; add its id to DECORATIONS (settings.ts) and register it
 * in THEMES.
 */

import type {JSX} from 'react';

import type {MotionParts} from '../motion';
import type {Decoration} from '../settings';
import {halloween} from './halloween';
import {hoth, hothReleased} from './hoth';
import {DITHER, PIXEL_BASE} from './pixel_art';
import {pixelDay} from './pixel_day';
import {pixelNight} from './pixel_night';
import {sakura} from './sakura';
import {skyDay, skyNight} from './sky';
import {sparkles as sparklesReleased} from './smooth';
import {sparklesRefined} from './sparkles';

/** A decoration: its sprites, their CSS and an optional scene background. */
export interface Theme {
  /** Only the theme's own sprites; DecorationLayer supplies the wrapper. */
  /** `roll` is a number from 0 to 1 that differs from one achievement to the next. */
  Layer: (props: {roll: number}) => JSX.Element;
  css: () => MotionParts;
  /** Card background for themes that paint their own scene. */
  background?: string;
  /**
   * 16-bit scene. Both kinds get the shared sprite rules and band variables;
   * "banded" skies also get the dither strips between the four bands,
   * "custom" ones draw their own backdrop.
   */
  pixel?: 'banded' | 'custom';
}

const THEMES: Record<Decoration, Theme | null> = {
  'none': null,
  'sparkles': sparklesRefined,
  'sky-day': skyDay,
  'sky-night': skyNight,
  'pixel-day': pixelDay,
  'pixel-night': pixelNight,
  'pixel-sakura': sakura,
  'pixel-halloween': halloween,
  'pixel-hoth': hoth,
};

// Keep the approved Hoth layers and Sparkles spin for the celebration.
// Painted skies and other backdrop colors are shared across tiers.
const RELEASED_THEMES: Partial<Record<Decoration, Theme>> = {
  'pixel-hoth': hothReleased,
  'sparkles': sparklesReleased,
};

function themeOf(decoration: Decoration, released: boolean): Theme | null {
  return (released && RELEASED_THEMES[decoration]) || THEMES[decoration];
}

/** Returns the card background of a decoration that paints its own scene. */
export function decorationBackground(
  decoration: Decoration,
  released = false,
): string | null {
  return themeOf(decoration, released)?.background ?? null;
}

/** Whether the decoration paints the whole card background. */
export function hasDecorationBackground(decoration: Decoration): boolean {
  return decorationBackground(decoration) !== null;
}

interface DecorationLayerProps {
  variant: Decoration;
  /** The scene as a platinum toast keeps it. */
  released?: boolean;
  /** Text that differs between achievements: a scene may vary itself by it. */
  seed?: string;
}

// A number from 0 to 1 out of a text (FNV-1a), the same for the same text.
function rollOf(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  }
  return (hash >>> 0) / 0x100000000;
}

/** Renders a decoration's sprites inside the shared `.ac-decoration` box. */
export function DecorationLayer({
  variant,
  released = false,
  seed = '',
}: DecorationLayerProps) {
  const theme = themeOf(variant, released);
  if (!theme) return null;
  const {Layer, pixel} = theme;
  return (
    <div className={pixel ? 'ac-decoration ac-px-decoration' : 'ac-decoration'}>
      {pixel === 'banded' &&
        [1, 2, 3].map((i) => (
          <span key={i} className={`ac-px-dither ac-px-d${i}`} />
        ))}
      <Layer roll={rollOf(seed)} />
    </div>
  );
}

const NO_DECORATION: MotionParts = {always: '', full: '', reduced: ''};
// DecorationLayer wraps every theme in .ac-decoration, so this rule goes ahead
// of the theme's own CSS.
const DECORATION_BASE = `
  .ac-decoration {
    position: absolute;
    inset: 0;
    overflow: hidden;
    border-radius: calc(var(--ac-radius) - 2px);
    pointer-events: none;
    z-index: 0;
  }`;

/** Returns the CSS of a decoration, shared base rules included. */
const sheets = new Map<Theme, MotionParts>();
export function decorationCss(
  decoration: Decoration,
  released = false,
): MotionParts {
  const theme = themeOf(decoration, released);
  if (!theme) return NO_DECORATION;
  const cached = sheets.get(theme);
  if (cached) return cached;
  const parts = theme.css();
  const base = [DECORATION_BASE];
  if (theme.pixel) base.push(PIXEL_BASE);
  if (theme.pixel === 'banded') base.push(DITHER);
  const sheet = {...parts, always: `${base.join('\n')}\n${parts.always}`};
  sheets.set(theme, sheet);
  return sheet;
}
