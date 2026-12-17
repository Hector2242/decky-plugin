/**
 * @fileoverview Spin and Blood as they were when the platinum toast was signed
 * off, frozen. A platinum toast that does not celebrate (a preview, Steam's
 * compact window) reveals its chalice with these, so work on the reveals in
 * motion.ts never reaches it. Change nothing here without the user's word.
 */

const REVEAL_FACE = '.ac-reveal .ac-face';
const REVEAL_TROPHY = '.ac-reveal .ac-trophy';
const REVEAL_FX = '.ac-reveal .ac-reveal-fx';
const FX_LIFE =
  '@keyframes ac-fx-life { from { opacity: 1; } to { opacity: 0; } }';

// Two faces with hidden backs: the icon turns away while the trophy turns in.
function flipReveal(
  degrees: number,
  durationMs: number,
  easing: string,
  start: number,
): string {
  const timing = `${durationMs}ms ${easing} ${start}ms`;
  // Neither side keeps a transform while it is the one on show: Chrome draws
  // a transformed layer resampled, half a pixel soft on an odd-height card.
  return `
    ${REVEAL_FACE}, ${REVEAL_TROPHY} { backface-visibility: hidden; }
    ${REVEAL_FACE} { animation: ac-face-out-${degrees} ${timing} forwards; }
    ${REVEAL_TROPHY} { animation: ac-face-in-${degrees} ${timing} backwards; }
    @keyframes ac-face-out-${degrees} {
      from { transform: perspective(300px) rotateY(0deg); }
      to   { transform: perspective(300px) rotateY(${degrees}deg); }
    }
    @keyframes ac-face-in-${degrees} {
      from { transform: perspective(300px) rotateY(-${degrees}deg); }
      to   { transform: perspective(300px) rotateY(0deg); }
    }`;
}

// Blood pours down over the art in columns that race each other, each led by
// a glossy bulb, until it is covered; then it fades away over the trophy so
// the red turns into the tier's colors. Shorter toasts play the whole timeline,
// from the toast's arrival, faster so the trophy still shows before the exit.
const BLOOD = '#9f0000';
const POUR_EASE = 'cubic-bezier(0.34, 0.03, 0.76, 0.94)';
const BULB_PX = 9;
const TURN_MS = 600;
const BLOOD_REST_MS = 300;
// One per `.ac-reveal-fx i`, side by side: left and width (% of the icon),
// start (ms after the reveal starts) and run (ms).
const COLUMNS: Array<[number, number, number, number]> = [
  [0, 12, 0, 1950],
  [12, 14, 200, 2340],
  [26, 11, 270, 1560],
  [37, 13, 290, 2410],
  [50, 12, 450, 1760],
  [62, 11, 250, 2150],
  [73, 14, 330, 2250],
  [87, 13, 410, 2010],
];
const BLOOD_MS =
  Math.max(...COLUMNS.map(([, , at, run]) => at + run)) + TURN_MS;

function bloodReveal(start: number, durationMs: number): string {
  const scale = Math.min(1, (durationMs - BLOOD_REST_MS) / (start + BLOOD_MS));
  const ms = (value: number): number => Math.floor(value * scale);
  const covered = Math.max(
    ...COLUMNS.map(([, , at, run]) => ms(start + at) + ms(run)),
  );
  // Columns overlap by a pixel so no seam shows between them.
  const columns = COLUMNS.map(
    ([left, width, at, run], n) => `
      ${REVEAL_FX} i:nth-child(${n + 1}) {
        left: ${left}%;
        width: calc(${width}% + 1px);
        animation: ac-blood-pour ${ms(run)}ms ${POUR_EASE} ${ms(start + at)}ms both;
      }`,
  );
  // Each column hangs from above the icon, so sliding it down reads as
  // pouring; its body stops at the middle of its wider bulb.
  return `
    ${REVEAL_TROPHY} {
      animation: ac-fade-in ${covered}ms steps(1, end) both;
    }
    ${REVEAL_FX} {
      animation: ac-fx-life ${ms(TURN_MS)}ms ease-in-out ${covered}ms both;
    }
    ${FX_LIFE}
    ${REVEAL_FX} i {
      height: calc(100% + ${BULB_PX}px);
      background: linear-gradient(${BLOOD} 0 0) 0 0 / 100% calc(100% - ${BULB_PX / 2}px) no-repeat;
    }
    ${REVEAL_FX} i::before {
      content: "";
      position: absolute;
      left: -15%;
      bottom: 0;
      width: 130%;
      height: ${BULB_PX}px;
      border-radius: 50%;
      background:
        radial-gradient(circle at 38% 32%, transparent 50%, rgb(255 255 255 / 0.5) 64%, transparent 76%),
        ${BLOOD};
    }
    ${columns.join('')}
    @keyframes ac-blood-pour { from { translate: 0 -100%; } }`;
}

/** The released reveals: each one's length (ms) and its CSS, as motion.ts keeps its own. */
export const RELEASED_REVEALS: {
  spin: [number, (start: number, durationMs: number) => string];
  blood: [number, (start: number, durationMs: number) => string];
} = {
  spin: [
    700,
    (start) => flipReveal(180, 700, 'cubic-bezier(0.45, 0, 0.2, 1)', start),
  ],
  blood: [BLOOD_MS, bloodReveal],
};
