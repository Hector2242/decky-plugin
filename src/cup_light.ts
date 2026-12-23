/**
 * @fileoverview The light on the three built-in cups: what the Trophy Glow
 * setting adds inside the icon. Bronze, silver and gold only, and only on the
 * built-in picture (a trophy image of the user's own keeps its plain tile).
 */

import {CUP_LIGHT, CUP_LIGHT_PAD} from './cup_light_art';
import type {TierGlow} from './settings';

/** The tiers whose trophy is one of the three cups. */
export type CupTier = 'bronze' | 'silver' | 'gold';

/** Whether a tier's trophy is one of the three cups. */
export function isCupTier(tier: string): tier is CupTier {
  return tier in CUP_LIGHT;
}

interface CupStage {
  /** The dark behind the rim: an rgb triplet and how deep it goes (0-1). */
  recess: [string, number];
  /** The floor the cup stands on: lit, mid and far tone. */
  floor: [string, string, string];
  /** The frame, lit from the top left like the cup. */
  frame: string;
  /** Brilliant's bloom: the tier's light as an rgb triplet, and its strength. */
  light: string;
  bloom: number;
}

// A cup reads by its bright rim: the tile is darkest behind the rim and lit
// low, where the foot stands. (It used to be lightest at the top, and a
// silver rim on silver-grey light was pewter.) Only silver takes it to near
// black: copper and gold are dark metals at this size, and on a black tile
// their lower bowl and handles went with it.
const STAGES: Record<CupTier, CupStage> = {
  silver: {
    recess: ['6 7 10', 0.92],
    floor: ['#5d646e', '#2b2f36', '#141619'],
    frame:
      'linear-gradient(140deg, #ffffff, #c4cad2 30%, #6f7680 68%, #d9dee4)',
    light: '226 236 250',
    // White on near black: at full strength the bloom washed the rim.
    bloom: 0.55,
  },
  bronze: {
    recess: ['26 12 4', 0.6],
    floor: ['#74441f', '#3f2613', '#28180e'],
    frame:
      'linear-gradient(140deg, #f8cfa8, #cd7f32 32%, #74400f 70%, #dc9a62)',
    light: '255 168 104',
    bloom: 1,
  },
  gold: {
    recess: ['24 14 0', 0.7],
    floor: ['#8f5d08', '#4c2e04', '#261700'],
    frame:
      'linear-gradient(140deg, #fff3c4, #f7c948 30%, #b47708 68%, #f2bd3e)',
    light: '255 206 96',
    bloom: 1,
  },
};

// The light maps reach a little past the cup's own box (CUP_CSS).
const CUP_INSET = 'round(18%, 2px)';
const pad = (inset: string): string =>
  `calc(${inset} - (100% - 2 * ${inset}) * ${CUP_LIGHT_PAD})`;
const MAP_BOX = `
      inset: ${(18 - 64 * CUP_LIGHT_PAD).toFixed(3)}%;
      inset: ${pad(CUP_INSET)};`;
const layer = (url: string): string =>
  `url("${url}") 0 0 / 100% 100% no-repeat`;

/**
 * The light on a tier's cup at a Trophy Glow level. Subtle stands the cup in
 * a recessed tile with a keyline on its lit side; Classic adds the light on
 * the metal; Brilliant lets the lit edges bloom. All of it is still: a
 * reflection that crossed the rim after the reveal could not be found at the
 * size the toast is shown.
 */
export function cupLightCss(
  tier: CupTier,
  level: Exclude<TierGlow, 'off'>,
  preserve = false,
): string {
  const stage = STAGES[tier];
  const floor =
    !preserve && tier === 'bronze'
      ? ['#925f36', '#4c2e1b', '#28180e']
      : stage.floor;
  const strength = !preserve && tier === 'gold' ? 0.72 : stage.bloom;
  const maps = CUP_LIGHT[tier];
  const tile = `.ac-${tier} .ac-trophy:has(> .ac-cup)`;
  // Brilliant: the lit edges bloom in the tier's light. (A light behind the
  // whole bowl greyed the tile and the cup sank back into it.)
  const bloom =
    level === 'brilliant'
      ? `filter: drop-shadow(0 0 1px rgb(${stage.light} / ${(0.85 * strength).toFixed(2)})) drop-shadow(0 0 3px rgb(${stage.light} / ${(0.3 * strength).toFixed(2)}));`
      : '';
  const light =
    level === 'subtle'
      ? layer(maps.rim)
      : `${layer(maps.metal)}, ${layer(maps.rim)}`;
  return `
    ${tile} {
      border-color: transparent;
      background:
        radial-gradient(ellipse 64% ${!preserve && tier === 'silver' ? 40 : 32}% at 50% 15%, rgb(${stage.recess[0]} / ${stage.recess[1]}), transparent) padding-box,
        radial-gradient(ellipse 96% 66% at 50% 98%, ${floor[0]}, ${floor[1]} 54%, ${floor[2]}) padding-box,
        ${stage.frame} border-box;
    }
    ${tile}::before {
      content: "";
      position: absolute;${MAP_BOX}
      pointer-events: none;
      background: ${light};
      ${bloom}
    }`;
}
