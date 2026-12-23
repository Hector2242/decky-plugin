/**
 * @fileoverview When the Quick Access preview replays its entrance.
 */

/** Changes closer together than this are one gesture (a held slider). */
export const REPLAY_QUIET_MS = 250;

/** What the preview is mounted with, the latest look, and when that came. */
export interface ReplayState {
  key: string;
  look: string;
  at: number;
}

/**
 * The state after `look` is seen at `now`. A change after a quiet spell
 * replays at once (the key follows it). One that follows another within
 * `REPLAY_QUIET_MS` keeps the mounted toast, which shows the new look without
 * replaying: replaying on every step of a held slider kept the card in its
 * entrance, never fully there, for as long as the slider was held.
 */
export function nextReplay(
  state: ReplayState,
  look: string,
  now: number,
): ReplayState {
  if (look === state.look) return state;
  const quiet = now - state.at > REPLAY_QUIET_MS;
  return {key: quiet ? look : state.key, look, at: now};
}
