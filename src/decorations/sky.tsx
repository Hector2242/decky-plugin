/**
 * @fileoverview Sky Day and Sky Night: one place at two hours, seen from above
 * a sea of clouds. Two ridges stand out of it and the nearer one carries an
 * observatory (a lit window at night); a cumulus tower stands in front of the
 * low sun or the moon, a bank rises behind the icon, a deck drifts over the
 * mountains' feet and high cloud runs toward the light. By day an airliner
 * climbs away from the sun, by night a satellite passes. Everything that does
 * not move is one painted picture (art/sky/paint.mjs writes sky_art.ts); the
 * sky itself is the card's own Secondary or Primary color deepened toward the
 * top, so recoloring a preset still recolors it.
 */

import type {CSSProperties, JSX} from 'react';

import {type MotionParts, LOOP_CYCLES, cycled} from '../motion';
import type {Theme} from './index';
import {
  SKY_ART,
  SKY_CLIMB,
  SKY_DAY_STOPS,
  SKY_LIGHT,
  SKY_MIST,
  SKY_NIGHT_STOPS,
  type SkyPicture,
} from './sky_art';

// The scene is laid out in the card's bottom 288x80 px.
const FRAME = {width: 288, height: 80};

// The scene is measured from the card's right edge, where its light stands:
// a narrower card (Quick Access shows the toast at 268px) loses sky on the
// left, never the sun. Only the left bank is measured from the left.
const east = (x: number, width: number) => FRAME.width - x - width;
const box = (picture: SkyPicture) =>
  `right: ${east(picture.x, picture.width)}px; top: calc(var(--ac-horizon) + ${picture.y}px); width: ${picture.width}px; height: ${picture.height}px;`;
const whole = (picture: SkyPicture) =>
  `url("${picture.url}") 0 0 / 100% 100% no-repeat`;

// A wingbeat's poses, each in a 12x8 box: up, half up, level, down.
const POSES = [
  'M0.4 0.6Q3.8 1.4 6 4.6Q8.2 1.4 11.6 0.6Q8.6 2.9 6.9 6.2Q6 7.2 5.1 6.2Q3.4 2.9 0.4 0.6Z',
  'M0.2 2.4Q3.6 1.6 6 4Q8.4 1.6 11.8 2.4Q8.6 3.4 6.9 5.8Q6 6.6 5.1 5.8Q3.4 3.4 0.2 2.4Z',
  'M0.2 4.2Q3.4 2.6 6 3.6Q8.6 2.6 11.8 4.2Q8.8 4.2 6.9 5.6Q6 6.2 5.1 5.6Q3.2 4.2 0.2 4.2Z',
  'M0.8 6.8Q3 3.4 6 3Q9 3.4 11.2 6.8Q8.8 5 6.9 5.2Q6 6 5.1 5.2Q3.2 5 0.8 6.8Z',
];
// Three beats and a glide on level wings, in 25 equal slots; the last slot of
// the glide lifts the wings half way, so the next beat starts from the pose it
// comes to (level to up used to skip the half-up one).
const BEAT = [0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 2, 1, 0, 1, 2]
  .concat(Array<number>(9).fill(2))
  .concat(1);
// The slot a still bird is shown in: gliding.
const GLIDE = 20;

interface Flight {
  // The frame that holds the birds, and each bird in it: where, how large,
  // and how many slots its wingbeat runs ahead.
  width: number;
  height: number;
  birds: Array<{x: number; y: number; size: number; lead: number}>;
  // One wingbeat cycle in seconds.
  beat: number;
  // Where the frame stands when nothing moves (x, y, scale).
  rest: [number, number, number];
  // Its way: percent of FLIGHT_S, x, y, scale, opacity.
  way: Array<[number, number, number, number, number]>;
}
// The birds rise from behind the tower, cross the sun and go off over the
// ridge, smaller and fainter with the distance: a pair whose wings never beat
// together, then one that follows lower and slower. Each group is one moving
// frame, so a bird costs no animation of its own.
const FLIGHT_S = 21;
const FLIGHTS: Flight[] = [
  {
    width: 28,
    height: 14,
    birds: [
      {x: 0, y: 0, size: 1, lead: 0},
      {x: 15, y: 6, size: 0.78, lead: 11},
    ],
    beat: 1.6,
    rest: [250, 30, 1.2],
    way: [
      [2, 273, 46, 1.22, 1],
      [6, 265, 39, 1.16, 1],
      [11, 258, 33, 1.04, 1],
      [17, 250, 29, 0.94, 1],
      [24, 243, 26, 0.82, 0.82],
      [30, 236, 24, 0.68, 0.4],
      [36, 230, 23, 0.56, 0],
    ],
  },
  {
    width: 12,
    height: 8,
    birds: [{x: 0, y: 0, size: 1, lead: 0}],
    beat: 2.1,
    rest: [279, 36, 0.9],
    way: [
      [15, 296, 58, 1, 1],
      [21, 289, 47, 0.96, 1],
      [27, 281, 39, 0.88, 1],
      [34, 271, 33, 0.76, 0.9],
      [41, 263, 29.5, 0.62, 0.5],
      [47, 256, 28, 0.5, 0],
    ],
  },
];

// A flight's wingbeat as a strip of frames: only the frames that differ are
// drawn (each bird's pose in it), and every slot names the one it shows.
const REELS = FLIGHTS.map(({birds}) => {
  const frames: number[][] = [];
  const order = [...BEAT.keys()].map((slot) => {
    const poses = birds.map(({lead}) => BEAT[(slot + lead) % BEAT.length]);
    const known = frames.findIndex((frame) => frame.join() === poses.join());
    return known < 0 ? frames.push(poses) - 1 : known;
  });
  return {frames, order};
});
// A pose's outline moved and sized (it is all absolute points).
const drawn = (pose: string, x: number, y: number, size: number) =>
  pose.replace(
    /([\d.]+) ([\d.]+)/g,
    (...point: string[]) =>
      `${+(+point[1] * size + x).toFixed(2)} ${+(+point[2] * size + y).toFixed(2)}`,
  );

// The sky deepens upward from the card's own color. Relative colors need
// Chromium 119; Steam's is newer, and older clients keep the plain gradient.
const sky = (
  stops: number[][],
  tone: (light: number) => string,
  sunlight = '',
) =>
  'linear-gradient(160deg, var(--ac-primary), var(--ac-secondary)); ' +
  `background: ${sunlight}linear-gradient(180deg, ${stops.map(([at, light]) => `${tone(light)} ${at}%`).join(', ')})`;
// A low sun picks up the user's lighter Primary color.
const DAY_SKY = sky(
  SKY_DAY_STOPS,
  (light) =>
    `oklch(from var(--ac-secondary) calc(l * ${light}) calc(c * 1.32) h)`,
  'radial-gradient(ellipse 96px 76px at calc(100% - 16px) 52%, color-mix(in srgb, var(--ac-primary), white 12%), transparent), radial-gradient(ellipse 190px 30px at 18% 0%, rgb(120 214 255 / .52), transparent), ',
);
const NIGHT_SKY = sky(
  SKY_NIGHT_STOPS,
  (light) =>
    `oklch(from var(--ac-primary) calc(l * ${light}) calc(c + 0.06) calc(h - 14))`,
);

// Leave the entire sky visible. Only the lettering gets a shadow.
const SKY_TEXT = `
  .ac-bronze .ac-eyebrow, .ac-bronze .ac-pill { color: var(--ac-tier-light); }
  .ac-plain .ac-eyebrow { color: var(--ac-text); }`;
const DAY_TEXT = `${SKY_TEXT}
  .ac-silver .ac-eyebrow, .ac-silver .ac-pill { color: var(--ac-tier-light); }
  .ac-title, .ac-desc, .ac-eyebrow, .ac-progress {
    text-shadow: 0 1px 2px rgb(25 60 90 / 0.75);
  }`;
const NIGHT_TEXT = `${SKY_TEXT}
  .ac-title, .ac-desc, .ac-eyebrow, .ac-progress {
    text-shadow: 0 1px 2px rgb(0 0 0 / 0.65);
  }`;

// The scene's own variables, two numbers that differ between achievements:
// by the first the clouds stand elsewhere and events fall at another time,
// by the second the meteor takes another line.
const rolled = (roll: number) =>
  ({
    '--ac-sky-roll': roll,
    '--ac-sky-turn': (roll * 97.13) % 1,
  }) as CSSProperties;

// The air behind the tower, then what stands in front of it.
function Air(): JSX.Element {
  return (
    <>
      <div className="ac-sky-mid" />
      <div className="ac-sky-far" />
      <div className="ac-sky-veil" />
    </>
  );
}
function Front(): JSX.Element {
  return (
    <>
      <div className="ac-sky-bank" />
      <div className="ac-sky-tower">
        <div className="ac-sky-light" />
      </div>
      <div className="ac-sky-tuft" />
      <div className="ac-sky-near" />
    </>
  );
}

function SkyDayLayer({roll}: {roll: number}): JSX.Element {
  return (
    <div className="ac-sky ac-sky-day" style={rolled(roll)}>
      <div className="ac-sky-back" />
      <div className="ac-sky-craft" />
      <Air />
      {FLIGHTS.map(({width, height, birds}, i) => (
        <span key={i} className={`ac-sky-flight ac-sky-flight-${i + 1}`}>
          <span className="ac-sky-window">
            <span className="ac-sky-wings">
              <svg
                viewBox={`0 0 ${REELS[i].frames.length * width} ${height}`}
                width={REELS[i].frames.length * width}
                height={height}
              >
                <path
                  d={REELS[i].frames
                    .flatMap((poses, frame) =>
                      poses.map((pose, bird) =>
                        drawn(
                          POSES[pose],
                          frame * width + birds[bird].x,
                          birds[bird].y,
                          birds[bird].size,
                        ),
                      ),
                    )
                    .join('')}
                />
              </svg>
            </span>
          </span>
        </span>
      ))}
      <Front />
    </div>
  );
}

function SkyNightLayer({roll}: {roll: number}): JSX.Element {
  return (
    <div className="ac-sky ac-sky-night" style={rolled(roll)}>
      <div className="ac-sky-back" />
      <div className="ac-sky-meteor">
        <i />
      </div>
      {[...STAR_PAIRS.keys()].map((i) => (
        <div key={i} className={`ac-sky-star ac-sky-star-${i + 1}`} />
      ))}
      <div className="ac-sky-craft" />
      <Air />
      <Front />
    </div>
  );
}

interface Glow {
  // The light's own air around it, and the light it lays on the deck.
  bloom: string;
  pool: string;
  // How far above the sun's middle the thin cloud that crosses the light is
  // hung.
  veil: number;
}

// What both hours share: where each picture lies and how the air moves. On a
// card lower than the scene the light stays in view: the scene is centred.
function scene(hour: 'day' | 'night', glow: Glow): string {
  const art = (part: string) =>
    SKY_ART[`${hour}${part[0].toUpperCase()}${part.slice(1)}`];
  const tile = (part: string) => `
    .ac-sky-${part} {
      left: 0;
      top: calc(var(--ac-horizon) + ${art(part).y}px);
      width: calc(100% + ${FRAME.width}px);
      height: ${art(part).height}px;
      background: url("${art(part).url}") 0 0 / ${FRAME.width}px 100% repeat-x;
    }`;
  // The light's glow reaches past the tower's own box: left and up.
  const reach = {left: 36, up: 16};
  const tower = art('tower');
  return `
    .ac-sky {
      /* Center the painting, but keep weather in the visible aperture. */
      --ac-horizon: max(calc(100% - 80px), calc(50% - 40px));
      position: absolute;
      inset: 0;
    }
    .ac-sky > div, .ac-sky-light { position: absolute; }
    /* Everything that stands still is one picture, over the mist that lies
       on the cloud sea. */
    .ac-sky-back {
      inset: var(--ac-horizon) 0 auto;
      height: 80px;
      background:
        url("${art('back').url}") right 0 top 0 / ${FRAME.width}px ${FRAME.height}px no-repeat,
        linear-gradient(transparent 66%, rgb(from ${SKY_MIST[hour]} r g b / calc(alpha * 0.14)) 77%, rgb(from ${SKY_MIST[hour]} r g b / calc(alpha * 0.46)) 88%, ${SKY_MIST[hour]});
    }
    ${tile('mid')}
    ${tile('far')}
    ${tile('near')}
    .ac-sky-near { top: auto; bottom: 0; height: 15px; }
    /* The moving lip must survive short cards. Keep a distinct scalloped
       edge crossing the fixed foothills, including in the 80px host. */
    .ac-sky-far { top: auto; bottom: -1px; height: 18px; }
    .ac-sky-veil {
      right: ${east(SKY_LIGHT.x - art('veil').width / 2, art('veil').width)}px;
      top: calc(var(--ac-horizon) + ${SKY_LIGHT.y - glow.veil}px);
      width: ${art('veil').width}px;
      height: ${art('veil').height}px;
      background: ${whole(art('veil'))};
    }
    .ac-sky-tuft {
      ${box(art('tuft'))}
      background: ${whole(art('tuft'))};
    }
    .ac-sky-craft {
      ${box(art('craft'))}
      background: ${whole(art('craft'))};
    }
    .ac-sky-bank {
      left: ${art('mass').x}px;
      top: calc(var(--ac-horizon) + ${art('mass').y}px);
      width: ${art('mass').width}px;
      height: ${art('mass').height}px;
      background: ${whole(art('mass'))};
    }
    .ac-sky-tower {
      ${box(tower)}
      background: ${whole(tower)};
    }
    /* All the light that comes and goes in one layer: the rim on the tower,
       the glow about the sun or moon and what it lays on the deck. */
    .ac-sky-light {
      left: ${-reach.left}px;
      top: ${-reach.up}px;
      width: ${tower.width + reach.left}px;
      height: ${tower.height + reach.up}px;
      background:
        url("${art('light').url}") ${reach.left}px ${reach.up}px / ${tower.width}px ${tower.height}px no-repeat,
        radial-gradient(circle 42px at ${SKY_LIGHT.x - tower.x + reach.left}px ${SKY_LIGHT.y - tower.y + reach.up}px, ${glow.bloom}),
        radial-gradient(ellipse 46px 11px at 34px ${74 - tower.y + reach.up}px, ${glow.pool}, transparent 70%);
    }`;
}
// The airliner holds one heading. Its path is the line its picture was painted
// along, so its trails lie where it has been.
const heading = (dx: number) =>
  `translate: ${dx}px ${(dx * SKY_CLIMB).toFixed(1)}px;`;
// The satellite's pass, left to right in even steps: a shallow arc, highest
// over the middle, that ends across the moon. It turns with the arc, keeping
// one side to the Earth, and comes out of the Earth's shadow past the text.
const PASS = [-24, 18, 60, 102, 144, 186, 228, 270, 312];
function pass(): string {
  const {x, width} = SKY_ART.nightCraft;
  const rest = x + width / 2;
  const fall = (at: number) => 0.0005 * (at - 96) ** 2;
  return PASS.map((at, n) => {
    const turn = Math.atan(0.001 * (at - 96)) * (180 / Math.PI);
    return `${(100 * n) / (PASS.length - 1)}% { translate: ${at - rest}px ${(fall(at) - fall(rest)).toFixed(1)}px; rotate: ${turn.toFixed(1)}deg; opacity: ${at < 150 ? 0.45 : 1}; }`;
  }).join('\n');
}
// The decks drift at their own depths in one wind, and the tower builds: it
// rises a little, fills out and sinks back, never the same on two toasts.
const AIR = `
  /* Pin each cloud to the edge it grows from. Its leading contour moves
     against the fixed ridge without exposing the clipped side of the art. */
  .ac-sky-bank { transform-origin: left bottom; animation: ac-sky-bank 13s ease-in-out -2s infinite; }
  .ac-sky-tower { transform-origin: right bottom; animation: ac-sky-build 16s ease-in-out -2s infinite; }
  @keyframes ac-sky-bank {
    0%, 100% { scale: 1.14 0.96; }
    50% { scale: 0.94 1.12; }
  }
  @keyframes ac-sky-build {
    0%, 100% { scale: 0.96 0.96; }
    52% { scale: 1.2 1.08; }
  }
  .ac-sky-tuft { animation: ac-sky-cross 9s linear infinite; }
  @keyframes ac-sky-cross {
    0% { translate: 29px 1px; opacity: 0; }
    9% { opacity: 1; }
    57% { opacity: 0.94; }
    82%, 100% { translate: -31px -2px; opacity: 0; }
  }
  .ac-sky-mid { animation: ac-sky-drift 45s linear calc(var(--ac-sky-roll, 0) * -45s) infinite; }
  .ac-sky-far { animation: ac-sky-drift 64s linear calc(var(--ac-sky-roll, 0) * -64s) infinite; }
  .ac-sky-near { animation: ac-sky-drift 28s linear calc(var(--ac-sky-roll, 0) * -28s) infinite; }
  @keyframes ac-sky-drift { to { translate: -${FRAME.width}px 0; } }`;

function skyDayCss(): MotionParts {
  const still = FLIGHTS.map(
    ({width, height, rest: [x, y, scale]}, i) => `
      .ac-sky-flight-${i + 1} { right: ${east(x, width)}px; top: calc(var(--ac-horizon) + ${y}px); scale: ${scale}; }
      .ac-sky-flight-${i + 1} .ac-sky-window { width: ${width}px; height: ${height}px; }
      .ac-sky-flight-${i + 1} .ac-sky-wings {
        width: ${REELS[i].frames.length * width}px;
        translate: ${-REELS[i].order[GLIDE] * width}px 0;
      }`,
  );
  const flying = FLIGHTS.map(({width, beat, rest, way}, i) => {
    const at = ([, x, y, scale]: number[]) =>
      `translate: ${x - rest[0]}px ${y - rest[1]}px; scale: ${scale};`;
    const {order} = REELS[i];
    const shown = (slot: number) => `translate: ${-order[slot] * width}px 0;`;
    // Only the slots where the frame changes.
    const beats = [...order.keys()]
      .filter((slot) => slot === 0 || order[slot] !== order[slot - 1])
      .map((slot): [number, string] => [slot * 4, shown(slot)]);
    return `
      .ac-sky-flight-${i + 1} { animation: ac-sky-flight-${i + 1} ${FLIGHT_S}s linear calc(1.15s + var(--ac-sky-roll, 0) * 0.28s) infinite backwards; }
      @keyframes ac-sky-flight-${i + 1} {
        0% { ${at(way[0])} opacity: 0; }
        ${way.map((point) => `${point[0]}% { ${at(point)} opacity: ${point[4]}; }`).join('\n')}
        100% { ${at(way[way.length - 1])} opacity: 0; }
      }
      .ac-sky-flight-${i + 1} .ac-sky-wings { animation: ac-sky-beat-${i + 1} ${beat * LOOP_CYCLES}s step-end infinite; }
      @keyframes ac-sky-beat-${i + 1} {
        ${cycled(beats)}
        100% { ${shown(order.length - 1)} }
      }`;
  });
  return {
    always: `${scene('day', {
      bloom:
        'transparent 19%, rgb(255 240 200 / 0.3) 24%, rgb(255 232 180 / 0.15) 36%, rgb(255 232 180 / 0.05) 55%, transparent 70%',
      pool: 'rgb(255 228 180 / 0.3)',
      veil: 6,
    })}
      /* At rest a thin cloud lies off the sun's lower left and the birds
         glide off the tower's shoulder. */
      .ac-sky-veil { translate: -9px 4px; }
      .ac-sky-flight { position: absolute; }
      .ac-sky-window, .ac-sky-wings { display: block; }
      .ac-sky-window { overflow: hidden; }
      .ac-sky-wings svg { display: block; fill: rgb(12 30 66 / 0.95); }
      ${still.join('\n')}
      ${DAY_TEXT}`,
    full: `${AIR}
      /* In sight from the first moment, just clear of the sun. With distance
         the haze takes some of it, so it never crowds the text it passes. */
      .ac-sky-craft { animation: ac-sky-fly 44s linear calc(-4.8s - var(--ac-sky-turn, 0) * 2s) infinite; }
      @keyframes ac-sky-fly {
        0% { ${heading(88)} }
        24% { opacity: 1; }
        38% { opacity: 0.45; }
        100% { ${heading(-328)} opacity: 0.45; }
      }
      /* A thin cloud forms beside the sun, crosses it and thins away;
         the sunlight on the tower and the deck sinks while it passes. */
      .ac-sky-veil { animation: ac-sky-veil-day 18s linear infinite; }
      .ac-sky-light { animation: ac-sky-light-day 18s ease-in-out infinite; }
      @keyframes ac-sky-veil-day {
        0% { translate: 14px 1px; opacity: 0; }
        8% { opacity: 1; }
        30% { opacity: 1; }
        46%, 100% { translate: -12px -1px; opacity: 0; }
      }
      @keyframes ac-sky-light-day {
        0%, 8% { opacity: 1; }
        26% { opacity: 0.45; }
        46%, 100% { opacity: 1; }
      }
      ${flying.join('\n')}`,
    reduced: '',
  };
}

// Each point has a companion on the same layer. Measure from the right
// and the visible top, so the smaller Quick Access card keeps the glints.
const STAR_PAIRS = [
  [
    [64, 6],
    [236, 8],
  ],
  [
    [35, 30],
    [185, 5],
  ],
  [
    [111, 5],
    [49, 38],
  ],
];

// Sample the original travel curve at 50ms intervals and normalize it
// across the wider track. The compact flight follows the same path.
const METEOR_WAY = [
  60, 54.2, 48.4, 43, 37.7, 32.4, 27.2, 22.4, 18.2, 15, 12.5, 10.3, 8.4, 6.7,
  5.1, 3.4, 1.8, 0,
]
  .map(
    (x, i, points) =>
      `${((i * 100) / (points.length - 1)).toFixed(3)}% { translate: ${(x * 1.3).toFixed(2)}px 0; }`,
  )
  .join('\n');

function skyNightCss(): MotionParts {
  // Each pair wavers on a long uneven rhythm of its own; the painted stars
  // under them never go out.
  const stars = STAR_PAIRS.map(
    ([[x, y], [farX, farY]], i) => `
      .ac-decoration .ac-sky-star-${i + 1} {
        right: ${x - 3.5}px;
        top: ${y - 3.5}px;
        animation-duration: ${[3.8, 4.7, 5.3][i]}s;
        animation-delay: ${[-0.08, -3.7, -2.8][i]}s;
      }
      .ac-sky-star-${i + 1}::before { left: ${x - farX}px; top: ${farY - y}px; }`,
  );
  return {
    always: `${scene('night', {
      bloom:
        'rgb(170 194 255 / 0.1), rgb(170 194 255 / 0.07) 36%, rgb(170 194 255 / 0.03) 56%, transparent 70%',
      pool: 'rgb(150 176 246 / 0.22)',
      veil: 10.5,
    })}

      .ac-sky-star, .ac-sky-star::before {
        width: 7px;
        height: 7px;
        background: radial-gradient(circle, #fff 15%, rgb(214 226 255 / 0.42) 34%, rgb(214 226 255 / 0) 66%);
      }
      .ac-sky-star::after {
        content: ''; position: absolute; inset: -1px;
        background: linear-gradient(90deg, transparent, white, transparent) center/100% 1px no-repeat,
          linear-gradient(transparent, white, transparent) center/1px 100% no-repeat;
      }
      .ac-sky-star::before { content: ''; position: absolute; }
      /* The visible top edge, even in the compact window. This is the
         window on its line, in the strip of sky above the copy; the streak
         comes in at its upper end and runs down it. The other line it can
         take lies further left. */
      .ac-sky-meteor {
        right: calc(${east(130, 60)}px + var(--ac-sky-turn, 0) * 24px);
        top: 0;
        width: 78px;
        height: 6px;
        transform-origin: 100% 50%;
        rotate: -4deg;
        overflow: hidden;
      }
      .ac-sky-meteor i {
        position: absolute;
        left: 0;
        top: 0;
        width: 44px;
        height: 6px;
        background:
          radial-gradient(circle at 3px 3px, #fff 1.15px, rgb(212 236 255 / .8) 1.7px, transparent 3px),
          linear-gradient(90deg, rgb(255 255 255 / 0.9), rgb(200 216 255 / 0.5) 22%, rgb(170 194 255 / 0.16) 60%, transparent) 3px 2px / 41px 2px no-repeat;
        translate: 78px 0;
        opacity: 0;
      }
      ${stars.join('\n')}
      /* At rest a thin cloud lies off the moon's lower left. */
      .ac-sky-veil { translate: -13px 5px; }
      ${NIGHT_TEXT}`,
    full: `${AIR}
      /* In sight from the first moment, just past the label. */
      .ac-sky-craft { animation: ac-sky-pass 40s linear calc(-27.4s - var(--ac-sky-turn, 0) * 1.2s) infinite; }
      @keyframes ac-sky-pass {
        ${pass()}
      }
      /* A thin cloud that lies across the moon drifts off and thins away,
         and the moonlight on the tower and the deck comes up; later one
         forms again. */
      .ac-sky-veil { animation: ac-sky-veil-night 18s linear infinite; }
      .ac-sky-light { animation: ac-sky-light-night 18s ease-in-out infinite; }
      @keyframes ac-sky-veil-night {
        0% { translate: -1.5px 0; opacity: 0.85; }
        8% { opacity: 0.85; }
        28%, 62% { translate: -17.5px -1px; opacity: 0; }
        62.01% { translate: 16.5px 1px; opacity: 0; }
        78% { opacity: 0.85; }
        100% { translate: -1.5px 0; opacity: 0.85; }
      }
      @keyframes ac-sky-light-night {
        0%, 6% { opacity: 0.35; }
        30%, 78% { opacity: 1; }
        100% { opacity: 0.35; }
      }
      /* The first scene closes during the burst. A second meteor arrives
         over the settled card after the cup is seated. */
      .ac-final .ac-sky-night { --ac-launch: 8.4s; }
      .ac-sky-star { animation: ac-sky-twinkle ease-in-out infinite; }
      @keyframes ac-sky-twinkle {
        0%, 100% { opacity: 0.24; }
        17% { opacity: 0.42; }
        20% { opacity: 1; }
        29% { opacity: 0.32; }
        53% { opacity: 0.65; }
        71% { opacity: 0.15; }
        81% { opacity: 0.55; }
      }
      /* One streak per unlock. Only its path and a small offset vary.
         Short holds get a 510ms pass before the first reveal. */
      .ac-sky-meteor i {
        animation: ac-sky-meteor var(--ac-flight, 850ms) linear calc(var(--ac-launch, 1.15s) + var(--ac-sky-roll, 0) * 0.09s) both;
      }
      @keyframes ac-sky-meteor {
        ${METEOR_WAY}
        0% { opacity: 1; }
        17.647% { opacity: 1; }
        52.941% { opacity: 0.85; }
        100% { opacity: 0; }
      }`,
    reduced: `
      .ac-sky-star { opacity: 0.65; }`,
  };
}

/** A daytime sky over a sea of clouds: the sun behind a cumulus tower, birds
 * crossing it, an observatory on the ridge. */
export const skyDay: Theme = {
  Layer: SkyDayLayer,
  css: skyDayCss,
  background: DAY_SKY,
};
/** The same place at night: the moon behind the tower, the Plough, and a lit
 * window at the observatory. */
export const skyNight: Theme = {
  Layer: SkyNightLayer,
  css: skyNightCss,
  background: NIGHT_SKY,
};
