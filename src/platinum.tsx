/**
 * @fileoverview The platinum celebration: the unlock that completes a game
 * arrives as any other toast, then all of it is drawn into a point of light:
 * its words, its artwork, and the card itself, crushed to a line and gone.
 * After a beat with only an ember left the point bursts: the line snaps back
 * out and opens into the platinum toast, with the chalice growing out of its
 * own diamond white-hot in the middle, before it takes the artwork's seat.
 */

import {type MotionParts, sheetSteps} from './motion';
import {FX_COLUMNS, FX_FRAME, FX_ROWS, FX_TAGS} from './platinum_fx';
import {
  CHALICE_FX_BOX,
  CHALICE_OUTLINE,
  CHALICE_SEAT,
  TrophyIcon,
} from './trophy_icon';

const sum = (times: readonly number[]): number =>
  times.reduce((total, time) => total + time, 0);

// The timeline, in ms after the toast arrives. The plain toast enters as it
// always does (every entrance has settled by 1100 ms) and can be read first.
const DRAIN_MS = 1800;
const DRAIN_LENGTH_MS = 380;
// The title is the last of the words to go, and the artwork braces with it;
// the glint opens where the words meet, as the artwork starts after them.
const TITLE_MS = DRAIN_MS + 130;
const BRACE_MS = TITLE_MS;
const BRACE_LENGTH_MS = 190;
const SPARK_MS = BRACE_MS + 220;
const PULL_LENGTH_MS = 540;
const DRAW_LENGTH_MS = BRACE_LENGTH_MS + PULL_LENGTH_MS;
const ARRIVE_MS = BRACE_MS + DRAW_LENGTH_MS;
// Its last frames are crushed into the glint.
const IMPACT_MS = ARRIVE_MS - FX_TAGS.impact.durations[0];
// The emptied card follows what it held: squeezed to a line of light, and
// the line to the point.
const CRUSH_MS = ARRIVE_MS + 240;
const CRUSH_LENGTH_MS = 400;
const GONE_MS = CRUSH_MS + CRUSH_LENGTH_MS;
// With all of it inside, the point has to hold it, and it wants out: a mass
// of light heaves against a shell that clamps it back, sooner and harder
// every time, shaking, light whipping out of it, until it is drawn in to a
// pinpoint and all of it comes back at once.
const HOLD_MS = 2100;
const BURST_MS = GONE_MS + HOLD_MS;
// When the mass heaves (ms into the hold).
const THROBS = [420, 760, 1050, 1290, 1480, 1630, 1750, 1850, 1930];
// The lobes it pushes out with: which way (deg), how big (px), its share of
// the reach, how much sooner than the heave it moves (ms), and whether it
// pushes on the even heaves or the odd ones, so the mass tries one side, then
// another. Unequal and unevenly placed, or it looks like a flower.
const LOBES: Array<
  [deg: number, size: number, reach: number, lead: number, even: boolean]
> = [
  [14, 18, 1, 0, true],
  [78, 12, 0.85, 20, false],
  [152, 16, 1.1, 40, true],
  [221, 20, 0.9, 60, false],
  [296, 13, 1, 30, true],
];
// What whips out of it: which way (deg), how far (px) and on which heave.
const LEAKS: Array<[deg: number, length: number, heave: number]> = [
  [205, 22, 1],
  [38, 26, 2],
  [296, 30, 3],
  [128, 34, 4],
  [350, 38, 5],
  [82, 40, 5],
  [250, 42, 6],
  [15, 44, 7],
  [165, 46, 7],
  [320, 46, 8],
  [100, 46, 8],
];
// The platinum card's scene starts under the plain toast while that sits
// still, not at the burst.
const SCENE_MS = 1200;
const BORN_LENGTH_MS = 560;
const GROW_LENGTH_MS = 600;
// It is white only while it grows: the heat then draws back into its
// middle.
const COOL_MS = BURST_MS + 70;
const COOL_LENGTH_MS = 360;
// Cooled, a band of light crosses the metal and each diamond fires as it
// passes: the crest's, the big one, the plaque's.
const SWEEP_MS = COOL_MS + COOL_LENGTH_MS + 60;
const SWEEP_LENGTH_MS = 700;
const GLINT_MS = 280;
const TWINKLE_MS = SWEEP_MS + 300;
// The chalice dips, hops into the seat and settles there.
const LIFT_MS = BURST_MS + 1500;
const FLY_MS = LIFT_MS + 130;
const FLY_LENGTH_MS = 540;
const LAND_MS = FLY_MS + FLY_LENGTH_MS;
const SEAT_LENGTH_MS = 420;
const HANDOFF_MS = LAND_MS + SEAT_LENGTH_MS;
// The words start back as the chalice comes down.
const TEXT_MS = LAND_MS - 60;
const TEXT_GAP_MS = 90;
const RISE_MS = 380;
const TEXT_END_MS = TEXT_MS + 2 * TEXT_GAP_MS + RISE_MS;
/** When the platinum toast has settled. */
export const PLATINUM_SETTLED_MS = TEXT_END_MS + 40;
/** The shortest display time: the settled toast stays up over 3 s. */
export const PLATINUM_MIN_MS = 12000;

// The cast chalice stands inside the card: its box at most this many px, and
// the drawing (0.914 of its box, outline included) this far from the edges.
const HERO_MAX = 66;
const HERO_MARGIN = 5;
const CHALICE_HEIGHT = 0.914;
// The seat's trophy tile has this border, and the chalice is sized inside it.
const TILE_BORDER = 2;
// An effect frame's window, in CSS px.
const FRAME = FX_FRAME / 2;

const RISE = 'cubic-bezier(0.2, 0.8, 0.2, 1)';
// A card crushed to a line keeps this much of its height.
const LINE = 0.05;
// What the card held is drawn into the point as streaks of light, from where
// it was: the words first, then the artwork's side, the scene and the card's
// ends. Each one: where it starts from the point (px), how far its path bends
// (deg), when it leaves (ms after the words start to go), how long it takes
// (ms), its length and width (px), its strength, and whether it carries the
// card's accent colour (the scene and the card) or is white (the words, the
// artwork). They leave while their source is still going and all of them
// stay inside the toast's window, which would cut them off.
const STREAKS: Array<
  [
    x: number,
    y: number,
    bend: number,
    delay: number,
    ms: number,
    length: number,
    width: number,
    strength: number,
    tinted: boolean,
  ]
> = [
  // The words: label, title, description.
  [118, -6, 8, 0, 450, 26, 2, 0.9, false],
  [64, -4, -6, 60, 400, 16, 2, 1, false],
  [126, 12, 10, 140, 460, 34, 2, 0.85, false],
  [86, 14, -9, 180, 420, 12, 3, 1, false],
  [38, 10, 12, 240, 380, 14, 2, 0.9, false],
  [108, 32, 7, 80, 480, 30, 2, 0.85, false],
  [58, 36, -10, 150, 440, 18, 3, 1, false],
  [72, 24, -13, 280, 400, 10, 3, 1, false],
  [14, 26, -14, 210, 360, 8, 2, 0.9, false],
  // The artwork's side, while it is drawn out.
  [-130, 0, -8, 300, 480, 36, 2, 0.8, false],
  [-112, 30, 9, 380, 450, 22, 3, 1, false],
  [-84, -14, -12, 450, 420, 16, 2, 0.9, false],
  [-36, 6, 15, 540, 360, 10, 3, 1, false],
  [-20, 30, 14, 600, 380, 12, 2, 0.9, false],
  // The scene, as it goes.
  [-50, -24, 11, 270, 420, 14, 2, 0.9, true],
  [30, -26, -8, 340, 400, 12, 2, 0.85, true],
  [96, -24, 9, 420, 450, 24, 2, 0.8, true],
  [-64, 48, -11, 390, 440, 20, 2, 0.9, true],
  [12, 52, 10, 480, 400, 14, 3, 0.95, true],
  [132, 44, -7, 510, 460, 32, 2, 0.8, true],
  // The card's ends, last.
  [144, 4, 6, 570, 450, 38, 2, 0.8, true],
  [-144, -10, -6, 600, 450, 34, 2, 0.8, true],
  [-140, 22, 6, 660, 440, 30, 2, 0.75, true],
  [-96, 46, 8, 630, 420, 26, 2, 0.8, true],
  [124, -18, -9, 680, 420, 22, 2, 0.8, true],
  [60, 50, 12, 700, 390, 16, 3, 0.9, true],
];

// Three comets wind into the point while it feeds, tightening and speeding
// up, the last one landing as the card starts to give. Each one: where it
// starts from the point (px), when it leaves (ms after the words start to go)
// and how long it takes (ms). A quarter turn in they are within 32px of the
// point, so they clear the window's top edge.
const COMETS: Array<[x: number, y: number, delay: number, ms: number]> = [
  [-104, 30, 220, 600],
  [122, -20, 400, 600],
  [-88, 40, 510, 580],
];
// The six rays the point throws when the chalice is cast, unequal on
// purpose: angle (deg, anticlockwise from the right), length and width (px).
const RAYS: Array<[deg: number, length: number, width: number]> = [
  [24, 35, 3.5],
  [78, 25, 2.5],
  [133, 35, 3],
  [199, 22, 2.5],
  [251, 33, 3],
  [318, 27, 2.5],
];
// The points of the bowl that catch the band as it crosses, left to right: x
// and y in the chalice's 64-unit drawing, and how tall the glint is there.
const GLINTS: Array<[x: number, y: number, size: number]> = [
  [12.5, 3, 12],
  [20.2, 3.8, 8],
  [43.8, 3.8, 8],
  [51.5, 3, 12],
  [50.5, 15.3, 7],
];
// A four-point star, taller than wide.
const STAR =
  'polygon(100% 50%, 57.5% 44.2%, 50% 0, 42.5% 44.2%, 0 50%, 42.5% 55.8%, 50% 100%, 57.5% 55.8%)';

/** Where the celebration happens in a card; px, y down. */
export interface PlatinumStage {
  /** The icon's size. */
  iconSize: number;
  /** From the icon's centre to the card's. */
  homeX: number;
  homeY: number;
  /** The card's height, border included. */
  cardHeight: number;
  /** From the words' left edge to the card's centre. */
  textX: number;
}

/**
 * The celebration's geometry as CSS tokens: the artwork's leading edge is
 * drawn to the point everything meets at, the middle of the card.
 */
export function platinumTokens({
  iconSize,
  homeX,
  homeY,
  cardHeight,
  textX,
}: PlatinumStage): Record<string, string> {
  const seatBox = (iconSize - 2 * TILE_BORDER) * CHALICE_SEAT;
  const heroBox = Math.max(
    seatBox,
    Math.min(HERO_MAX, (cardHeight - 2 * HERO_MARGIN) / CHALICE_HEIGHT),
  );
  const x = homeX;
  const y = homeY;
  const distance = Math.hypot(x, y);
  // From the artwork's centre to its leading edge, or to the point inside it.
  const half = Math.min(iconSize / 2, distance);
  const along = (length: number, part: number): number =>
    distance > 0 ? (part / distance) * length : 0;
  const round = (value: number): number => Math.round(value * 100) / 100;
  const px = (value: number): string => `${round(value)}px`;
  return {
    '--ac-hero-scale': String(round(heroBox / seatBox)),
    '--ac-fx-scale': String(round(heroBox / CHALICE_FX_BOX)),
    '--ac-home-x': px(homeX),
    '--ac-home-y': px(homeY),
    '--ac-lean': homeX < 0 ? '7deg' : '-7deg',
    '--ac-pull-x': px(along(distance - half, x)),
    '--ac-pull-y': px(along(distance - half, y)),
    '--ac-nose-x': px(along(half, x)),
    '--ac-nose-y': px(along(half, y)),
    '--ac-pull-angle': `${round((Math.atan2(y, x) * 180) / Math.PI)}deg`,
    '--ac-text-x': px(textX),
  };
}

function Sprite({name}: {name: string}) {
  return (
    <i className={`ac-sprite ac-plat-${name}`}>
      <b />
    </i>
  );
}

/**
 * The celebration's layers over the cards: the line the card is crushed to,
 * the burst's light, the streaks and effect frames at the point everything is
 * drawn to, and the chalice thrown out of it, which flies to the seat.
 */
export function PlatinumEffects({trophyUrl}: {trophyUrl: string}) {
  return (
    <>
      <div className="ac-plat-seam" aria-hidden="true" />
      <div className="ac-plat-line" aria-hidden="true" />
      <div className="ac-plat-burst" aria-hidden="true">
        <i className="ac-plat-charge" />
        <div className="ac-plat-core">
          <i className="ac-plat-pressure" />
          <div className="ac-plat-lobes">
            {LOBES.map(([deg]) => (
              <i key={deg} />
            ))}
          </div>
          <i className="ac-plat-ember" />
          <i className="ac-plat-shell" />
          <div className="ac-plat-leaks">
            {LEAKS.map(([deg]) => (
              <i key={deg} />
            ))}
          </div>
        </div>
        <i className="ac-plat-halo" />
        <i className="ac-plat-gather" />
        <i className="ac-plat-ring" />
      </div>
      <div className="ac-plat-debris" aria-hidden="true">
        {STREAKS.map(([x, y]) => (
          <i key={`${x} ${y}`} />
        ))}
      </div>
      <div className="ac-plat-comets" aria-hidden="true">
        {COMETS.map(([x, y]) => (
          <i key={`${x} ${y}`} />
        ))}
      </div>
      <div className="ac-plat-fx" aria-hidden="true">
        <Sprite name="spark" />
        <Sprite name="impact" />
        <Sprite name="flash" />
        <div className="ac-plat-rays">
          {RAYS.map(([deg]) => (
            <i key={deg} />
          ))}
        </div>
      </div>
      <div className="ac-plat-fly" aria-hidden="true">
        <i className="ac-plat-catch" />
        <div className="ac-plat-flyer">
          <div className="ac-plat-hop">
            <div className="ac-plat-body">
              <div className="ac-plat-grow">
                {trophyUrl ? (
                  <img src={trophyUrl} alt="" />
                ) : (
                  <>
                    <TrophyIcon chalice hero />
                    <i className="ac-sprite ac-twinkle ac-plat-crest">
                      <b />
                    </i>
                    <i className="ac-sprite ac-twinkle ac-plat-plaque">
                      <b />
                    </i>
                    <span className="ac-plat-glints">
                      {GLINTS.map(([x, y]) => (
                        <i key={`${x} ${y}`} />
                      ))}
                    </span>
                    {/* The chalice in white, hot from the cast, and the
                        band of light that crosses it once it has cooled. */}
                    <span className="ac-plat-heat">
                      <i />
                      <b />
                    </span>
                    <svg className="ac-plat-defs" aria-hidden="true">
                      <clipPath
                        id="ac-plat-outline"
                        clipPathUnits="objectBoundingBox"
                        transform="scale(0.015625)"
                      >
                        <path d={CHALICE_OUTLINE} />
                      </clipPath>
                    </svg>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

/**
 * The celebration's motion over the plain card (`.ac-plain`) and the platinum
 * one under it (`.ac-final`). Static rules leave the platinum toast at rest.
 */
export function platinumCss(): MotionParts {
  const sprite = (
    name: keyof typeof FX_TAGS,
    startMs: number,
    holdMs = 0,
  ): string => {
    const tag = FX_TAGS[name];
    // A held animation keeps its last frame up for `holdMs`.
    const durations =
      holdMs > 0 ? [...tag.durations.slice(0, -1), holdMs] : tag.durations;
    const steps = sheetSteps(`ac-fx-${name}`, FX_COLUMNS, FX_ROWS, {
      from: tag.from,
      durations,
    });
    return `
      .ac-plat-${name} b { animation: ac-fx-${name} ${steps.ms}ms step-end ${startMs}ms; }
      ${steps.keyframes}`;
  };
  // The glint stays lit until the artwork reaches it.
  const sparkLead = sum(FX_TAGS.spark.durations.slice(0, -1));
  const at = (ms: number, of: number): string =>
    `${Math.round((ms * 1000) / of) / 10}%`;
  const pull = (share: number): string =>
    `translate: calc(var(--ac-pull-x) * ${share}) calc(var(--ac-pull-y) * ${share});`;
  // The pull's outline: tail, shoulder and nose, down each side. Whole, it is
  // clear of the artwork however it is turned.
  const whole =
    'polygon(-30% -30%, 50% -30%, 130% -30%, 130% 130%, 50% 130%, -30% 130%)';
  // What is left of the artwork's length as it reaches the point.
  const endLength = 0.22;
  const turned = 'rotate: var(--ac-pull-angle);';
  const braced = `${turned} ${pull(-0.04)} scale: 0.9 0.94; filter: contrast(1) brightness(1); clip-path: ${whole};`;
  const drawn = (share: number): string =>
    at(BRACE_LENGTH_MS + PULL_LENGTH_MS * share, DRAW_LENGTH_MS);
  const sizeMs = HANDOFF_MS - LIFT_MS;
  const sized = (ms: number): string => at(ms - LIFT_MS, sizeMs);
  const point = '50% 50%';
  // A streak lies along its way in, its bright end leading.
  const streaks = STREAKS.map(
    ([x, y, bend, delay, ms, length, width, strength, tinted], n) => `
      .ac-plat-debris i:nth-child(${n + 1}) {
        --ac-streak-a: ${Math.round((Math.atan2(y, x) * 180) / Math.PI)}deg;
        --ac-streak-r: ${Math.round(Math.hypot(x, y))}px;
        --ac-streak-bend: ${bend}deg;
        --ac-streak-o: ${strength};${tinted ? '\n        --ac-streak-c: color-mix(in srgb, var(--ac-accent) 55%, #fff);' : ''}
        top: ${-width / 2}px;
        width: ${length}px;
        height: ${width}px;
        animation: ac-plat-streak ${ms}ms cubic-bezier(0.55, 0, 0.9, 0.45) ${DRAIN_MS + delay}ms;
      }`,
  ).join('');
  const comets = COMETS.map(
    ([x, y, delay, ms], n) => `
      .ac-plat-comets i:nth-child(${n + 1}) {
        --ac-comet-a: ${Math.round((Math.atan2(y, x) * 180) / Math.PI)}deg;
        --ac-comet-r: ${Math.round(Math.hypot(x, y))}px;
        animation: ac-plat-comet ${ms}ms linear ${DRAIN_MS + delay}ms;
      }`,
  ).join('');
  const rays = RAYS.map(
    ([deg, length, width], n) => `
      .ac-plat-rays i:nth-child(${n + 1}) { --ac-ray-a: ${-deg}deg; top: ${-width / 2}px; width: ${length}px; height: ${width}px; }`,
  ).join('');
  const pct = (share: number): string => `${(share * 100).toFixed(2)}%`;
  // A moment of the hold as a keyframe stop of an animation that starts
  // `lead` ms before it.
  const held = (ms: number, lead = 0): string => at(ms + lead, HOLD_MS + lead);
  // A heave swells until this moment, never past half the way to the next.
  const swell = (n: number): number =>
    THROBS[n] + Math.min(90, ((THROBS[n + 1] ?? HOLD_MS - 70) - THROBS[n]) / 2);
  // How far out the mass gets on a heave (px): further every time.
  const reach = (n: number): number => 5 + 1.6 * n;
  const lobe = (out: number, long: number, wide: number): string =>
    `transform: rotate(var(--ac-lobe-a)) translateX(calc(var(--ac-lobe-r) * ${out.toFixed(1)}px)) scale(${long.toFixed(2)}, ${wide.toFixed(2)});`;
  // A lobe's heaves: drawn tight, then pushed out, hard on its own heaves
  // and a little on the others.
  const lobeFrames = (even: boolean): string =>
    THROBS.map((ms, n) => {
      const share = (n % 2 === 0) === even ? 1 : 0.15;
      return `
        ${held(ms)} { ${lobe(2, 0.7, 0.7)} animation-timing-function: ease-out; }
        ${held(swell(n))} { ${lobe(reach(n) * share, 1.2 + 0.08 * n, 0.85 + 0.06 * n)} animation-timing-function: ease-in-out; }`;
    }).join('');
  const lobes = LOBES.map(
    ([deg, size, share, lead, even], n) => `
      .ac-plat-lobes i:nth-child(${n + 1}) { left: ${-size / 2}px; top: ${-size / 2}px; width: ${size}px; height: ${size}px; --ac-lobe-a: ${-deg}deg; --ac-lobe-r: ${share}; animation: ac-plat-lobe-${even ? 'a' : 'b'} ${HOLD_MS}ms linear ${GONE_MS - lead}ms; }`,
  ).join('');
  // The ember tightens, then swells further than the last time; the glow
  // around it grows with it.
  const throbs = THROBS.map(
    (ms, n) => `
        ${held(ms, 30)} { scale: ${(0.7 + 0.03 * n).toFixed(2)}; animation-timing-function: ease-out; }
        ${held(swell(n), 30)} { scale: ${(1.15 + 0.1 * n).toFixed(2)}; animation-timing-function: ease-in-out; }`,
  ).join('');
  const swells = [...THROBS.keys()]
    .map(
      (n) => `
        ${held(swell(n))} { opacity: ${(0.3 + 0.07 * n).toFixed(2)}; scale: ${(0.5 + 0.13 * n).toFixed(2)}; }`,
    )
    .join('');
  // The shell turns faster as the hold goes on (deg).
  const spun = (ms: number): string =>
    `rotate: ${Math.round(20 + 340 * (ms / HOLD_MS) ** 2)}deg;`;
  // Every heave knocks the shell wider and out of round; it clamps back
  // down, and flickers once the mass is nearly through.
  const knocks = THROBS.map((ms, n) => {
    const wide = 1.04 + 0.04 * n;
    const skew = n % 2 ? 0.07 : -0.07;
    return `
        ${held(ms)} { opacity: ${n > 5 ? 0.45 : 0.8}; scale: 0.94; ${spun(ms)} animation-timing-function: ease-out; }
        ${held(swell(n))} { opacity: 1; scale: ${(wide + skew).toFixed(2)} ${(wide - skew).toFixed(2)}; ${spun(swell(n))} animation-timing-function: ease-in; }`;
  }).join('');
  // The whole of it shakes harder as it goes.
  const SHAKE_MS = 630;
  const shakes = [...Array(Math.floor((HOLD_MS - 70 - SHAKE_MS) / 50)).keys()]
    .map((k) => {
      const ms = SHAKE_MS + 50 * (k + 1);
      const far = 2.6 * ((ms - SHAKE_MS) / (HOLD_MS - SHAKE_MS)) ** 1.5;
      return `
        ${held(ms)} { translate: ${(far * Math.cos(k * 2.4)).toFixed(1)}px ${(far * Math.sin(k * 3.7)).toFixed(1)}px; }`;
    })
    .join('');
  const leaks = LEAKS.map(
    ([deg, length, heave], n) => `
      .ac-plat-leaks i:nth-child(${n + 1}) { --ac-ray-a: ${-deg}deg; width: ${length}px; animation: ac-plat-leak ${Math.max(140, 260 - 15 * heave)}ms linear ${GONE_MS + THROBS[heave] + 30}ms; }`,
  ).join('');
  // The band's wide bar reaches a point of the drawing this far into its
  // crossing: it starts 61% left of the box, travels 190% and leans 24deg.
  const crossed = (x: number, y: number): number =>
    ((x / 64) * 100 + 61 - (50 - (y / 64) * 100) * 0.445) / 190;
  const glints = GLINTS.map(
    ([x, y, size], n) => `
      .ac-plat-glints i:nth-child(${n + 1}) { left: ${pct((x - size * 0.36) / 64)}; top: ${pct((y - size / 2) / 64)}; width: ${pct((size * 0.72) / 64)}; height: ${pct(size / 64)}; animation-delay: ${Math.round(SWEEP_MS + SWEEP_LENGTH_MS * crossed(x, y)) - GLINT_MS * 0.45}ms; }`,
  ).join('');
  // A comet's place on its way in: turned this far about the point (deg), at
  // this share of its starting distance, its tail swung this far behind (deg)
  // and stretched this much.
  const wound = (
    turn: number,
    left: number,
    tail: number,
    stretch: number,
  ): string =>
    `transform: rotate(calc(var(--ac-comet-a) + ${turn}deg)) translateX(calc(var(--ac-comet-r) * ${left})) rotate(${tail}deg) scaleX(${stretch});`;
  const thrown = (out: number, long: number, wide: number): string =>
    `transform: rotate(var(--ac-ray-a)) translateX(${out}%) scale(${long}, ${wide});`;
  // The twinkle's frame, as a share of the chalice's box.
  const glint = (FRAME / CHALICE_FX_BOX) * 100;
  const stone = (y: number): string => `${(y * 100 - glint / 2).toFixed(2)}%`;
  const hopMs = LAND_MS - LIFT_MS;
  const hero = 'var(--ac-hero-scale, 1.6)';
  // The seat gives under the chalice and springs back; the chalice with it.
  const seat = (share: number): number => LAND_MS + SEAT_LENGTH_MS * share;
  return {
    always: `
      .ac-celebrate { --ac-icon-size: 48px; }
      .ac-plain { display: none; }
      .ac-plat-fx, .ac-plat-fly, .ac-plat-line, .ac-plat-seam, .ac-plat-burst, .ac-plat-debris, .ac-plat-comets {
        position: absolute;
        opacity: 0;
        pointer-events: none;
      }
      .ac-plat-fx, .ac-plat-burst, .ac-plat-debris, .ac-plat-comets {
        left: 50%;
        top: 50%;
        z-index: 3;
        width: 0;
        height: 0;
      }
      .ac-plat-fx { scale: var(--ac-fx-scale, 1); }
      .ac-plat-burst { z-index: 2; }
      .ac-plat-line, .ac-plat-seam {
        inset: 0;
        z-index: 2;
        background: #fff;
        transform-origin: ${point};
      }
      .ac-plat-line { border-radius: var(--ac-radius); }
      /* A seam of light: its ends run out to points. */
      .ac-plat-seam { clip-path: polygon(0 50%, 12% 0, 88% 0, 100% 50%, 88% 100%, 12% 100%); }
      .ac-plat-burst i { position: absolute; opacity: 0; }
      /* The point's light: a glow that builds as it feeds, an ember that
         lasts through the beat, the burst's glow and its one ring. */
      .ac-plat-charge, .ac-plat-halo, .ac-plat-pressure {
        border-radius: 50%;
        background: radial-gradient(closest-side, rgb(255 255 255 / 0.95), rgb(255 255 255 / 0.35) 42%, rgb(255 255 255 / 0));
      }
      .ac-plat-charge, .ac-plat-pressure { left: -36px; top: -36px; width: 72px; height: 72px; }
      .ac-plat-halo { left: -88px; top: -44px; width: 176px; height: 88px; }
      .ac-plat-ember {
        left: -14px;
        top: -14px;
        width: 28px;
        height: 28px;
        border-radius: 50%;
        background: radial-gradient(closest-side, #fff 22%, rgb(255 255 255 / 0.55) 36%, rgb(255 255 255 / 0));
      }
      .ac-plat-ring, .ac-plat-gather {
        left: -42px;
        top: -42px;
        box-sizing: border-box;
        width: 84px;
        height: 84px;
        border: 2px solid #fff;
        border-radius: 50%;
      }
      /* A streak: white-hot at its leading end, fading behind it. */
      .ac-plat-debris i {
        position: absolute;
        left: 0;
        opacity: 0;
        border-radius: 1px;
        transform-origin: 0 50%;
        background: linear-gradient(90deg, #fff 12%, var(--ac-streak-c, #fff) 34%, rgb(255 255 255 / 0));
      }
      /* A comet: a bright head and the tail it drags. */
      .ac-plat-comets i {
        position: absolute;
        left: 0;
        top: -2px;
        width: 42px;
        height: 4px;
        opacity: 0;
        transform-origin: 0 50%;
        background: linear-gradient(90deg, #fff 18%, rgb(255 255 255 / 0.5) 55%, rgb(255 255 255 / 0));
        clip-path: polygon(0 50%, 6% 0, 14% 0, 100% 50%, 14% 100%, 6% 100%);
      }
      /* The burst's frames and rays are thrown past the card. */
      .ac-plat-flash { scale: 1.55; }
      .ac-plat-core, .ac-plat-lobes, .ac-plat-rays, .ac-plat-leaks { position: absolute; left: 0; top: 0; }
      .ac-plat-lobes i {
        border-radius: 50%;
        background: radial-gradient(closest-side, #fff 68%, rgb(255 255 255 / 0));
      }
      /* The shell: two arcs with pointed ends. */
      .ac-plat-shell {
        left: -24px;
        top: -24px;
        box-sizing: border-box;
        width: 48px;
        height: 48px;
        border: 2px solid;
        border-color: #fff transparent;
        border-radius: 50%;
      }
      .ac-plat-rays { scale: 1.6; }
      .ac-plat-rays i, .ac-plat-glints i, .ac-plat-leaks i { position: absolute; opacity: 0; background: #fff; }
      .ac-plat-rays i, .ac-plat-leaks i { left: 0; transform-origin: 0 50%; clip-path: polygon(0 50%, 30% 0, 100% 50%, 30% 100%); }
      .ac-plat-leaks i { top: -1.5px; height: 3px; }
      .ac-plat-glints { position: absolute; inset: 0; }
      .ac-plat-glints i { clip-path: ${STAR}; }
      /* In game at the bottom the point is some 36px under the window's top
         edge, which would cut the burst's light: it is drawn smaller there. */
      .ac-toast[data-edge~="ingame"]:not([data-edge~="top"]) .ac-plat-burst,
      .ac-toast[data-edge~="ingame"]:not([data-edge~="top"]) .ac-plat-comets { scale: 0.66; }
      .ac-toast[data-edge~="ingame"]:not([data-edge~="top"]) .ac-plat-flash { scale: 1.05; }
      .ac-toast[data-edge~="ingame"]:not([data-edge~="top"]) .ac-plat-rays { scale: 0.95; }
      .ac-plat-fx .ac-sprite {
        left: ${-FRAME / 2}px;
        top: ${-FRAME / 2}px;
        width: ${FRAME}px;
        height: ${FRAME}px;
      }
      /* Drawn arriving from the left: turned to the way the artwork comes. */
      .ac-plat-impact { rotate: var(--ac-pull-angle); }
      .ac-plat-fly { inset: 0; z-index: 4; }
      /* The seat's rim, lit as the chalice lands in it. */
      .ac-plat-catch {
        position: absolute;
        left: var(--ac-disc-x);
        top: var(--ac-disc-y);
        box-sizing: border-box;
        width: calc(var(--ac-icon-size) + 8px);
        height: calc(var(--ac-icon-size) + 8px);
        margin: calc(var(--ac-icon-size) / -2 - 4px) 0 0 calc(var(--ac-icon-size) / -2 - 4px);
        border: 2px solid #fff;
        border-radius: calc(var(--ac-icon-radius) + 4px);
        opacity: 0;
      }
      .ac-plat-flyer, .ac-plat-hop { position: absolute; left: 0; top: 0; width: 0; height: 0; }
      .ac-plat-flyer { left: var(--ac-disc-x); top: var(--ac-disc-y); }
      /* The chalice's box at its largest: a seat-sized one scaled up is drawn
         small and shown soft on the Deck. It shrinks to the icon's seat. */
      .ac-plat-body {
        --ac-plat-box: calc((var(--ac-icon-size) - ${2 * TILE_BORDER}px) * ${CHALICE_SEAT} * ${hero});
        position: absolute;
        left: calc(var(--ac-plat-box) / -2);
        top: calc(var(--ac-plat-box) / -2);
        width: var(--ac-plat-box);
        height: var(--ac-plat-box);
      }
      .ac-plat-grow, .ac-plat-grow .ac-chalice, .ac-plat-heat {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
      }
      /* A custom trophy is drawn at 74% of the icon. */
      .ac-plat-grow > img {
        position: absolute;
        inset: ${(50 - 37 / CHALICE_SEAT).toFixed(2)}%;
        width: ${(74 / CHALICE_SEAT).toFixed(2)}%;
        height: ${(74 / CHALICE_SEAT).toFixed(2)}%;
        object-fit: contain;
      }
      /* The chalice's heat: a white disc about its middle, cut to its
         outline. */
      .ac-plat-defs { position: absolute; width: 0; height: 0; }
      .ac-plat-heat { opacity: 0; clip-path: url(#ac-plat-outline); }
      .ac-plat-heat i {
        position: absolute;
        left: -50%;
        top: -50%;
        width: 200%;
        height: 200%;
        border-radius: 50%;
        background: radial-gradient(closest-side, #fff 80%, rgb(255 255 255 / 0));
      }
      /* The band: a wide bar of light and a thin one after it, hard-edged. */
      .ac-plat-heat b {
        position: absolute;
        left: -70%;
        top: -40%;
        width: 34%;
        height: 180%;
        opacity: 0;
        rotate: 24deg;
        background: linear-gradient(90deg, rgb(255 255 255 / 0) 8%, rgb(255 255 255 / 0.78) 9%, rgb(255 255 255 / 0.78) 46%, rgb(255 255 255 / 0) 47%, rgb(255 255 255 / 0) 66%, rgb(255 255 255 / 0.6) 67%, rgb(255 255 255 / 0.6) 78%, rgb(255 255 255 / 0) 79%);
      }
      /* The small diamonds' glints, smaller than the big one's. */
      .ac-plat-crest { top: ${stone(7.6 / 64)}; scale: 0.5; }
      .ac-plat-plaque { top: ${stone(53.6 / 64)}; scale: 0.42; }`,
    full: `
      .ac-plat-fx, .ac-plat-fly, .ac-plat-burst, .ac-plat-debris, .ac-plat-comets, .ac-plat-heat { opacity: 1; }

      /* The plain toast, over the platinum one. Once its words and artwork
         have gone into the point it is crushed after them: to a line, white
         with it, then the line into the point. */
      .ac-plain {
        display: block;
        position: absolute;
        inset: 0;
        z-index: 1;
        transform-origin: ${point};
        animation:
          ac-plat-strain ${CRUSH_MS - IMPACT_MS}ms linear ${IMPACT_MS}ms,
          ac-plat-crush ${CRUSH_LENGTH_MS}ms linear ${CRUSH_MS}ms forwards,
          ac-plat-wait 1ms ${GONE_MS}ms forwards;
      }
      /* It gives toward the point as the artwork lands (a transform, so the
         crush's scale can share the element on the compositor). */
      @keyframes ac-plat-strain {
        0% { transform: scale(1, 1); animation-timing-function: ease-out; }
        34% { transform: scale(0.965, 0.9); animation-timing-function: ease-in-out; }
        74% { transform: scale(1.01, 1.035); animation-timing-function: ease-in; }
        100% { transform: scale(1, 1); }
      }
      /* Its scene is drawn to the point after the words (no clip-path: it
         dropped frames on the Deck), and its light after the scene: the card
         darkens under what streams into the point. */
      .ac-plain .ac-decoration {
        transform-origin: ${point};
        animation: ac-plat-scene ${ARRIVE_MS + 60 - BRACE_MS}ms cubic-bezier(0.55, 0, 0.85, 0.5) ${BRACE_MS}ms forwards;
      }
      @keyframes ac-plat-scene {
        45% { opacity: 0.6; }
        100% { opacity: 0; scale: 0.45; }
      }
      .ac-plain::after {
        content: '';
        position: absolute;
        inset: 0;
        border-radius: var(--ac-radius);
        background: #04060b;
        opacity: 0;
        animation: ac-plat-dim ${CRUSH_MS - SPARK_MS}ms ease-in ${SPARK_MS}ms forwards;
      }
      @keyframes ac-plat-dim { to { opacity: 0.6; } }
      @keyframes ac-plat-fade { to { opacity: 0; } }
      @keyframes ac-plat-wait { from, to { display: none; } }
      @keyframes ac-plat-crush {
        0% { scale: 1 1; animation-timing-function: cubic-bezier(0.6, 0, 0.9, 0.5); }
        55% { opacity: 1; scale: 0.56 ${LINE}; animation-timing-function: cubic-bezier(0.5, 0, 0.8, 0.4); }
        72% { opacity: 0; }
        100% { opacity: 0; scale: 0 ${LINE}; }
      }
      /* The white is only ever a line. A seam of light flares out of the
         point as the dark card closes on it, and closes with it. */
      .ac-plat-seam { animation: ac-plat-seam ${CRUSH_LENGTH_MS}ms linear ${CRUSH_MS}ms; }
      @keyframes ac-plat-seam {
        0%, 38% { opacity: 0; scale: 0.2 ${LINE}; animation-timing-function: ease-out; }
        55% { opacity: 1; scale: 0.6 ${LINE}; animation-timing-function: cubic-bezier(0.5, 0, 0.8, 0.4); }
        100% { opacity: 1; scale: 0 ${LINE}; }
      }
      /* After the beat a line snaps back out of the point; the platinum card
         opens from it in its own colours, so the white is gone before it is
         a slab. */
      .ac-plat-line { animation: ac-plat-line ${BORN_LENGTH_MS}ms linear ${BURST_MS}ms; }
      @keyframes ac-plat-line {
        0% { opacity: 1; scale: 0 ${LINE}; animation-timing-function: cubic-bezier(0.1, 0.8, 0.2, 1); }
        20% { opacity: 1; scale: 1.04 ${LINE}; animation-timing-function: ease-out; }
        38%, 100% { opacity: 0; scale: 1.03 ${LINE * 2}; }
      }
      .ac-plain .ac-card { height: 100%; }
      .ac-plain .ac-card::after { animation-duration: 900ms; animation-iteration-count: 1; }
      .ac-plain .ac-icon { z-index: 3; }

      /* The words go first, drawn toward the point: the label and the
         description, then the title. */
      .ac-plain .ac-text > * {
        transform-origin: var(--ac-text-x, 50%) 50%;
        animation: ac-plat-drain ${DRAIN_LENGTH_MS}ms cubic-bezier(0.5, 0, 0.9, 0.5) ${DRAIN_MS}ms forwards;
      }
      .ac-plain .ac-text > .ac-eyebrow { --ac-drain-y: 7px; }
      .ac-plain .ac-text > .ac-title { --ac-drain-y: -11px; animation-delay: ${TITLE_MS}ms; }
      .ac-plain .ac-text > .ac-desc, .ac-plain .ac-text > .ac-progress { --ac-drain-y: -30px; animation-delay: ${DRAIN_MS + 60}ms; }
      /* Each line thins to a thread on its way to the point's height. */
      @keyframes ac-plat-drain {
        65% { opacity: 1; }
        to { opacity: 0; scale: 0.06 0.4; translate: 0 var(--ac-drain-y, 0px); }
      }

      /* The artwork: it braces, then is drawn out nose first along the way to
         the point, thinning to a thread that whitens as it gets there. Its frame
         turns to that way and the picture turns back, so only the pull's shape
         is slanted; turned only once it moves, or it is drawn soft at rest. */
      .ac-plain .ac-face {
        animation:
          ac-plat-draw ${DRAW_LENGTH_MS}ms linear ${BRACE_MS}ms forwards,
          ac-plat-gone 1ms ${ARRIVE_MS}ms forwards;
      }
      .ac-plain .ac-art { animation: ac-plat-upright ${DRAW_LENGTH_MS}ms linear ${BRACE_MS}ms forwards; }
      @keyframes ac-plat-upright { from, to { rotate: calc(var(--ac-pull-angle) * -1); } }
      /* The effect frames take over from the last of it. */
      @keyframes ac-plat-gone { to { visibility: hidden; } }
      @keyframes ac-plat-draw {
        0% {
          ${turned}
          translate: 0 0;
          scale: 1 1;
          filter: contrast(1) brightness(1);
          clip-path: ${whole};
          animation-timing-function: cubic-bezier(0.2, 0.8, 0.3, 1);
        }
        ${at(BRACE_LENGTH_MS * 0.7, DRAW_LENGTH_MS)} { ${braced} }
        ${drawn(0)} { ${braced} animation-timing-function: cubic-bezier(0.5, 0, 0.8, 0.6); }
        ${drawn(0.3)} {
          ${turned}
          ${pull(0.06)}
          scale: 1.24 0.92;
          filter: contrast(1) brightness(1);
          clip-path: polygon(-30% -30%, 55% -30%, 130% 24%, 130% 76%, 55% 130%, -30% 130%);
          animation-timing-function: linear;
        }
        ${drawn(0.6)} {
          ${turned}
          ${pull(0.26)}
          scale: 1.42 0.86;
          filter: contrast(0.92) brightness(1.1);
          clip-path: polygon(-30% -30%, 40% -6%, 100% 44%, 100% 56%, 40% 106%, -30% 130%);
        }
        ${drawn(0.85)} {
          ${turned}
          ${pull(0.62)}
          scale: 1.3 0.7;
          filter: contrast(0.6) brightness(1.5);
          clip-path: polygon(-30% -30%, 10% 4%, 100% 47%, 100% 53%, 10% 96%, -30% 130%);
        }
        /* Its back end whips in after the nose, which has reached the point. */
        100% {
          ${turned}
          translate:
            calc(var(--ac-pull-x) + var(--ac-nose-x) * ${1 - endLength})
            calc(var(--ac-pull-y) + var(--ac-nose-y) * ${1 - endLength});
          scale: ${endLength} 0.2;
          filter: contrast(0.1) brightness(2.2);
          clip-path: polygon(-30% -30%, 10% 30%, 100% 50%, 100% 50%, 10% 70%, -30% 130%);
        }
      }

      ${sprite('spark', SPARK_MS, IMPACT_MS - SPARK_MS - sparkLead)}
      /* The glint swells as the artwork nears it. */
      .ac-plat-spark { animation: ac-plat-swell ${IMPACT_MS - BRACE_MS - BRACE_LENGTH_MS}ms cubic-bezier(0.5, 0, 1, 0.6) ${BRACE_MS + BRACE_LENGTH_MS}ms; }
      @keyframes ac-plat-swell { to { scale: 2; } }
      ${sprite('impact', IMPACT_MS)}
      ${streaks}
      /* In along its way, slow to leave and stretching as it speeds up. One
         transform, so the bend stays about the point. */
      @keyframes ac-plat-streak {
        0% { opacity: 0; transform: rotate(var(--ac-streak-a)) translateX(var(--ac-streak-r)) scaleX(0.25); }
        22% { opacity: var(--ac-streak-o); }
        88% { opacity: var(--ac-streak-o); }
        100% {
          opacity: 0;
          transform: rotate(calc(var(--ac-streak-a) + var(--ac-streak-bend))) translateX(0px) scaleX(1.3);
        }
      }
      ${comets}
      /* Round the point and into it: faster and tighter each turn, the tail
         swinging round behind and shortening, so it never sticks out past the
         window. One transform, so the turn stays about the point. */
      @keyframes ac-plat-comet {
        0% { opacity: 0; ${wound(0, 1, -10, 0.3)} }
        12% { opacity: 1; }
        40% { ${wound(36, 0.52, -45, 1)} }
        62% { ${wound(95, 0.26, -70, 0.75)} }
        80% { ${wound(190, 0.12, -82, 0.55)} }
        92% { opacity: 1; ${wound(320, 0.04, -88, 0.4)} }
        100% { opacity: 0; ${wound(420, 0, -90, 0.15)} }
      }
      /* The point charges as it feeds, and an ember of it lasts through the
         beat before the burst: it draws in, then lets go. */
      .ac-plat-charge { animation: ac-plat-charge ${GONE_MS - SPARK_MS}ms cubic-bezier(0.4, 0, 0.8, 0.6) ${SPARK_MS}ms; }
      @keyframes ac-plat-charge {
        0% { opacity: 0; scale: 0.15; }
        88% { opacity: 1; scale: 1; animation-timing-function: ease-in; }
        100% { opacity: 1; scale: 0.08; }
      }
      /* The hold. A mass of light heaves against the shell that holds it,
         one side and then another, sooner and further every time; the
         shell is knocked wide and clamps back, the glow swells, light whips
         out and is pulled back, all of it shakes; then it is drawn in to a
         pinpoint and bursts. */
      .ac-plat-core { animation: ac-plat-shake ${HOLD_MS}ms linear ${GONE_MS}ms; }
      @keyframes ac-plat-shake {
        0%, ${held(SHAKE_MS)} { translate: 0 0; }
        ${shakes}
        ${held(HOLD_MS - 10)}, 100% { translate: 0 0; }
      }
      .ac-plat-ember { animation: ac-plat-ember ${HOLD_MS + 30}ms linear ${GONE_MS - 30}ms; }
      @keyframes ac-plat-ember {
        0% { opacity: 1; scale: 1.1; animation-timing-function: ease-out; }
        ${held(220, 30)} { scale: 0.7; }
        ${throbs}
        ${held(HOLD_MS - 70, 30)} { opacity: 1; scale: 2.1; animation-timing-function: ease-in; }
        ${held(HOLD_MS - 10, 30)} { opacity: 1; scale: 0.3; }
        100% { opacity: 1; scale: 1.6; }
      }
      .ac-plat-pressure { animation: ac-plat-pressure ${HOLD_MS}ms linear ${GONE_MS}ms; }
      @keyframes ac-plat-pressure {
        0% { opacity: 0; scale: 0.2; }
        ${held(220)} { opacity: 0.2; scale: 0.35; }
        ${swells}
        ${held(HOLD_MS - 70)} { opacity: 1; scale: 1.6; animation-timing-function: ease-in; }
        ${held(HOLD_MS - 10)} { opacity: 1; scale: 0.08; }
        100% { opacity: 0; scale: 0.08; }
      }
      ${lobes}
      @keyframes ac-plat-lobe-a {
        0% { opacity: 0; ${lobe(0, 0.4, 0.4)} }
        ${held(260)} { opacity: 1; ${lobe(2, 0.7, 0.7)} }
        ${lobeFrames(true)}
        ${held(HOLD_MS - 70)} { opacity: 1; ${lobe(reach(THROBS.length), 1.9, 1.4)} animation-timing-function: ease-in; }
        ${held(HOLD_MS - 10)}, 100% { opacity: 1; ${lobe(0, 0.2, 0.2)} }
      }
      @keyframes ac-plat-lobe-b {
        0% { opacity: 0; ${lobe(0, 0.4, 0.4)} }
        ${held(260)} { opacity: 1; ${lobe(2, 0.7, 0.7)} }
        ${lobeFrames(false)}
        ${held(HOLD_MS - 70)} { opacity: 1; ${lobe(reach(THROBS.length), 1.9, 1.4)} animation-timing-function: ease-in; }
        ${held(HOLD_MS - 10)}, 100% { opacity: 1; ${lobe(0, 0.2, 0.2)} }
      }
      /* The shell shuts round it, turns, and is drawn in with it. */
      .ac-plat-shell { animation: ac-plat-shell ${HOLD_MS}ms linear ${GONE_MS}ms; }
      @keyframes ac-plat-shell {
        0% { opacity: 0; scale: 1.7; rotate: 0deg; animation-timing-function: ease-out; }
        ${held(300)} { opacity: 0.85; scale: 1; ${spun(300)} }
        ${knocks}
        ${held(HOLD_MS - 70)} { opacity: 1; scale: 1.5; ${spun(HOLD_MS - 70)} animation-timing-function: ease-in; }
        ${held(HOLD_MS - 10)} { opacity: 1; scale: 0.1; ${spun(HOLD_MS)} }
        100% { opacity: 0; scale: 0.1; ${spun(HOLD_MS)} }
      }
      ${leaks}
      @keyframes ac-plat-leak {
        0% { opacity: 1; ${thrown(15, 0.15, 1)} animation-timing-function: ease-out; }
        35% { opacity: 1; ${thrown(40, 0.6, 1)} animation-timing-function: ease-in; }
        100% { opacity: 0; ${thrown(5, 0.1, 0.6)} }
      }

      /* The burst's light: a flash and its rays, a glow behind the chalice,
         a ring thrown out round it (all of it inside the toast's window,
         which would cut it off). */
      ${sprite('flash', BURST_MS)}
      ${rays}
      /* Each ray shoots out of the point, lets go of it and thins away. */
      .ac-plat-rays i { animation: ac-plat-ray 420ms linear ${BURST_MS + 50}ms; }
      @keyframes ac-plat-ray {
        0% { opacity: 1; ${thrown(28, 0.4, 1.3)} animation-timing-function: ease-out; }
        22% { opacity: 1; ${thrown(36, 0.64, 1)} }
        50% { opacity: 1; ${thrown(56, 0.5, 0.82)} }
        78% { opacity: 0.85; ${thrown(84, 0.26, 0.6)} }
        100% { opacity: 0; ${thrown(112, 0.05, 0.4)} }
      }
      /* Each point of the bowl catches the band as it passes. */
      .ac-plat-glints i { animation: ac-plat-glint ${GLINT_MS}ms linear; }
      ${glints}
      @keyframes ac-plat-glint {
        0% { opacity: 1; scale: 0.1; animation-timing-function: cubic-bezier(0.2, 0.7, 0.3, 1); }
        45% { opacity: 1; scale: 1; animation-timing-function: cubic-bezier(0.6, 0, 0.9, 0.4); }
        100% { opacity: 1; scale: 0.1; }
      }
      .ac-plat-halo { animation: ac-plat-halo ${LIFT_MS - BURST_MS}ms linear ${BURST_MS}ms; }
      @keyframes ac-plat-halo {
        0% { opacity: 0; scale: 0.2; animation-timing-function: ease-out; }
        9% { opacity: 1; scale: 1.1; animation-timing-function: ease-in-out; }
        40% { opacity: 0.4; scale: 1; }
        100% { opacity: 0; scale: 0.9; }
      }
      .ac-plat-ring { animation: ac-plat-ring 380ms cubic-bezier(0.1, 0.7, 0.3, 1) ${BURST_MS + 20}ms; }
      .ac-plat-gather { animation: ac-plat-gather ${Math.round(CRUSH_MS + CRUSH_LENGTH_MS * 0.38) - ARRIVE_MS}ms cubic-bezier(0.5, 0, 0.9, 0.5) ${ARRIVE_MS}ms; }
      /* With the card emptied, a ring closes on the point as the crush begins. */
      @keyframes ac-plat-gather {
        0% { opacity: 0; scale: 1; }
        35% { opacity: 0.5; }
        100% { opacity: 0.85; scale: 0.05; }
      }
      @keyframes ac-plat-ring {
        0% { opacity: 1; scale: 0.08; }
        35% { opacity: 0.7; }
        100% { opacity: 0; scale: 1.06; }
      }

      /* The platinum toast is born from the line; its scene only starts
         then, its seat appears as the chalice leaves for it and its words
         wait for the chalice. */
      .ac-final .ac-decoration { animation: ac-plat-wait ${SCENE_MS}ms; }
      .ac-final .ac-card {
        transform-origin: ${point};
        animation: ac-plat-born ${BORN_LENGTH_MS}ms linear ${BURST_MS}ms backwards;
      }
      @keyframes ac-plat-born {
        0% { opacity: 0; scale: 0 ${LINE}; animation-timing-function: cubic-bezier(0.1, 0.8, 0.2, 1); }
        20% { opacity: 1; scale: 1.04 ${LINE}; animation-timing-function: cubic-bezier(0.2, 0.7, 0.3, 1); }
        60% { opacity: 1; scale: 1.02 1.1; animation-timing-function: ease-in-out; }
        82% { opacity: 1; scale: 0.995 0.97; animation-timing-function: ease-in-out; }
        100% { opacity: 1; scale: 1 1; }
      }
      /* Its shine passes once, after the words have been read. */
      .ac-final .ac-card::after { animation-delay: ${TEXT_END_MS + 1200}ms; animation-iteration-count: 1; }
      .ac-final .ac-trophy::after { animation-delay: ${LAND_MS + 2800}ms; }
      /* No fill on the seat's give: a seat kept on its own layer is drawn soft. */
      .ac-final .ac-icon {
        animation:
          ac-plat-open 300ms ${RISE} ${FLY_MS + 120}ms backwards,
          ac-plat-seat ${SEAT_LENGTH_MS}ms linear ${LAND_MS}ms;
      }
      @keyframes ac-plat-open { from { opacity: 0; scale: 0.6; } }
      /* A transform: the seat's opening scale shares the element. */
      @keyframes ac-plat-seat {
        0% { transform: scale(1); animation-timing-function: ease-out; }
        30% { transform: scale(0.84); animation-timing-function: ease-in-out; }
        65% { transform: scale(1.08); animation-timing-function: ease-in-out; }
        100% { transform: scale(1); }
      }
      .ac-final .ac-ring { animation: ac-fade-in 300ms ease-out ${LAND_MS}ms backwards; }
      /* Its rim catches the light as the chalice lands, giving with it. */
      .ac-plat-catch {
        animation:
          ac-plat-catch 520ms linear ${LAND_MS}ms,
          ac-plat-seat ${SEAT_LENGTH_MS}ms linear ${LAND_MS}ms;
      }
      @keyframes ac-plat-catch {
        0% { opacity: 0; }
        14% { opacity: 1; animation-timing-function: ease-out; }
        100% { opacity: 0; }
      }
      .ac-final .ac-chalice, .ac-final .ac-trophy > img { animation: ac-fade-in 1ms linear ${HANDOFF_MS}ms backwards; }
      .ac-final .ac-twinkle b { animation-delay: ${HANDOFF_MS + 60}ms; }
      .ac-final .ac-eyebrow { animation: ac-plat-rise ${RISE_MS}ms ${RISE} ${TEXT_MS}ms backwards; }
      .ac-final .ac-title { animation: ac-plat-rise ${RISE_MS}ms ${RISE} ${TEXT_MS + TEXT_GAP_MS}ms backwards; }
      .ac-final .ac-desc, .ac-final .ac-progress { animation: ac-plat-rise ${RISE_MS}ms ${RISE} ${TEXT_MS + 2 * TEXT_GAP_MS}ms backwards; }
      @keyframes ac-plat-rise { from { opacity: 0; translate: 0 6px; } }

      /* The chalice grows out of the point, white-hot, and a little past
         its size; the heat then draws back into its middle, the foot and the
         petals' tips cooling first. */
      .ac-plat-grow {
        animation:
          ac-fade-in 30ms linear ${BURST_MS + 30}ms backwards,
          ac-plat-grow ${GROW_LENGTH_MS}ms linear ${BURST_MS + 30}ms backwards;
      }
      @keyframes ac-plat-grow {
        0% { scale: 0.12; animation-timing-function: cubic-bezier(0.25, 0.5, 0.2, 1); }
        46% { scale: 1.2; animation-timing-function: ease-in-out; }
        76% { scale: 0.96; animation-timing-function: ease-in-out; }
        100% { scale: 1; }
      }
      .ac-plat-heat i { scale: 0; animation: ac-plat-cool ${COOL_LENGTH_MS}ms cubic-bezier(0.2, 0.2, 0.6, 1) ${COOL_MS}ms backwards; }
      @keyframes ac-plat-cool { from { scale: 1; } to { scale: 0; } }
      .ac-plat-heat b { animation: ac-plat-sweep ${SWEEP_LENGTH_MS}ms linear ${SWEEP_MS}ms; }
      @keyframes ac-plat-sweep {
        from { opacity: 1; translate: 0 0; }
        to { opacity: 1; translate: 560% 0; }
      }
      .ac-plat-body .ac-twinkle b { animation-delay: ${TWINKLE_MS}ms; animation-iteration-count: 1; }
      .ac-plat-body .ac-plat-crest b { animation-delay: ${SWEEP_MS + 200}ms; }
      .ac-plat-body .ac-plat-plaque b { animation-delay: ${SWEEP_MS + 430}ms; }
      /* Its small stones go as it shrinks: the seat's chalice has none. */
      .ac-plat-body .ac-stones { animation: ac-plat-fade 260ms linear ${FLY_MS + 60}ms forwards; }

      /* It stands still (a scale running under it would keep it drawn at its
         largest size and shown soft), then dips and hops over to the seat and
         down into it; the seat gives under it, then the toast's own takes
         over. */
      .ac-plat-body {
        animation:
          ac-plat-size ${sizeMs}ms linear ${LIFT_MS}ms forwards,
          ac-plat-land 90ms linear ${HANDOFF_MS}ms forwards;
      }
      @keyframes ac-plat-size {
        0% { scale: 1; animation-timing-function: ease-out; }
        ${sized(FLY_MS)} { scale: 0.96; animation-timing-function: cubic-bezier(0.45, 0, 0.6, 1); }
        ${sized(LAND_MS)} { scale: calc(1 / ${hero}); animation-timing-function: ease-out; }
        ${sized(seat(0.3))} { scale: calc(0.84 / ${hero}); animation-timing-function: ease-in-out; }
        ${sized(seat(0.65))} { scale: calc(1.08 / ${hero}); animation-timing-function: ease-in-out; }
        100% { scale: calc(1 / ${hero}); }
      }
      @keyframes ac-plat-land { to { opacity: 0; } }
      .ac-plat-flyer {
        translate: var(--ac-home-x) 0;
        animation: ac-plat-fly ${FLY_LENGTH_MS * 0.85}ms cubic-bezier(0.4, 0, 0.4, 1) ${FLY_MS}ms forwards;
      }
      @keyframes ac-plat-fly { to { translate: 0 0; } }
      .ac-plat-hop {
        translate: 0 var(--ac-home-y);
        animation: ac-plat-hop ${hopMs}ms linear ${LIFT_MS}ms forwards;
      }
      /* It leans into the throw and comes down upright. */
      @keyframes ac-plat-hop {
        0% { translate: 0 var(--ac-home-y); rotate: 0deg; animation-timing-function: ease-out; }
        ${at(FLY_MS - LIFT_MS, hopMs)} {
          translate: 0 calc(var(--ac-home-y) + 4px);
          rotate: calc(var(--ac-lean) * -0.4);
          animation-timing-function: cubic-bezier(0.3, 0.6, 0.5, 1);
        }
        ${at(FLY_MS - LIFT_MS + FLY_LENGTH_MS * 0.5, hopMs)} {
          translate: 0 calc(var(--ac-home-y) * 0.35 - 15px);
          rotate: var(--ac-lean);
          animation-timing-function: cubic-bezier(0.6, 0, 1, 0.7);
        }
        100% { translate: 0 0; rotate: 0deg; }
      }`,
    reduced: `
      .ac-final .ac-card { animation: ac-fade-in 300ms ease-out both; }`,
  };
}
