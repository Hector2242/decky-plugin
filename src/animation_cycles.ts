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
