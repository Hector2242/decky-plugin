/**
 * @fileoverview The trophy a toast's icon turns into: each tier's own picture
 * (trophy_art.ts), the platinum chalice in a box of its own with the glint on
 * its big diamond.
 */

import {sheetSteps} from './motion';
import {FX_COLUMNS, FX_FRAME, FX_ROWS, FX_SHEET, FX_TAGS} from './platinum_fx';
import type {TrophyTier} from './settings';
import {CHALICE_RECT, TROPHY_ART} from './trophy_art';

/** Light, base and dark tone of each tier's metal. */
export const TIER_SHADES: Record<TrophyTier, [string, string, string]> = {
  bronze: ['#f2b47a', '#cd7f32', '#7a4519'],
  silver: ['#ffffff', '#c0c0c0', '#6f7680'],
  gold: ['#fff4b0', '#ffd700', '#a87b00'],
  platinum: ['#ffffff', '#e5e4e2', '#7c8ea6'],
};

/**
 * A cup in the icon's trophy tile: about 64% of it (28px in a 48px icon, the
 * size of the drawn cup the pictures replaced; at 36px the handles all but
 * touched a round icon's ring), an even number of px from each edge where the
 * client can round, so its edges fall on whole pixels at 1x and at 1.5x.
 */
export const CUP_CSS = `
    .ac-icon .ac-trophy > .ac-cup {
      width: 64%;
      height: 64%;
      width: calc(100% - 2 * round(18%, 2px));
      height: calc(100% - 2 * round(18%, 2px));
    }`;

/** The chalice's box against the icon it sits in. */
export const CHALICE_SEAT = 0.78;
/** The chalice size the effect frames are drawn for, in px. */
export const CHALICE_FX_BOX = 84;
/** How far down the chalice's box its big diamond is widest (0-1): where its glint sits. */
export const CHALICE_GEM_Y = 0.27;
// The effect frames are drawn at twice the size they show at: the glint's
// window against the chalice's box.
const GLINT_BOX = (FX_FRAME / 2 / CHALICE_FX_BOX) * 100;

/**
 * The chalice's box and its picture in it, and the windows onto the effect
 * sheet: a strip of frames behind each window, moved a whole frame at a time.
 */
export const CHALICE_CSS = `
    .ac-chalice {
      position: relative;
      flex: none;
      width: ${CHALICE_SEAT * 100}%;
      height: ${CHALICE_SEAT * 100}%;
    }
    .ac-chalice .ac-cup {
      position: absolute;
      left: ${CHALICE_RECT[0]}%;
      top: ${CHALICE_RECT[1]}%;
      width: ${CHALICE_RECT[2]}%;
      height: ${CHALICE_RECT[3]}%;
    }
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

/**
 * The tier's trophy: its picture, decoded before the frame it is first shown
 * in (a reveal must not open on an empty tile), and for platinum the chalice
 * with the glint on its big diamond.
 */
export function TrophyIcon({tier}: {tier: TrophyTier}) {
  const cup = (
    <img className="ac-cup" src={TROPHY_ART[tier]} alt="" decoding="sync" />
  );
  if (tier !== 'platinum') return cup;
  return (
    <span className="ac-chalice" aria-hidden="true">
      {cup}
      <span className="ac-sprite ac-twinkle">
        <b />
      </span>
    </span>
  );
}
