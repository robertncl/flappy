import { DT } from "./engine";

/** Longest stretch of time one frame may catch up on (s). */
const MAX_FRAME = 0.25;
/** How far a frame's duration may be off a multiple of DT/2 and still count as it (s). */
const SNAP = 0.001;

/**
 * Turns frame timestamps into a number of fixed simulation steps.
 *
 * Browsers round timestamps (to 0.1 ms or even 1 ms), so on a 60 Hz display
 * frames last 16.6 or 16.7 ms: just under or over one step. Accumulated as is,
 * that runs 0, 1 or 2 steps per frame almost at random, which shows as judder.
 * Durations within SNAP of a multiple of DT/2 (60 Hz, 120 Hz and dropped
 * frames) are therefore taken as exactly that. What snapping adds or removes
 * is tracked and paid back a whole step at a time, so the game keeps real time
 * on displays that aren't exactly 60 Hz.
 */
export function createClock(): { steps: (now: number) => number; pause: () => void } {
  /** Timestamp of the previous frame (ms); null restarts the clock at the next one. */
  let last: number | null = null;
  let acc = 0;
  /** Real time minus snapped time so far (s). */
  let drift = 0;

  return {
    steps(now) {
      let dt = Math.min((now - (last ?? now)) / 1000, MAX_FRAME);
      last = now;
      const snapped = (Math.round(dt / (DT / 2)) * DT) / 2;
      if (snapped > 0 && Math.abs(dt - snapped) <= SNAP) {
        drift += dt - snapped;
        dt = snapped;
        if (Math.abs(drift) >= DT) {
          const step = Math.sign(drift) * DT;
          acc += step;
          drift -= step;
        }
      }
      acc += dt;
      let n = 0;
      // The epsilon keeps float rounding from splitting an exact step.
      while (acc >= DT - 1e-9) {
        acc -= DT;
        n++;
      }
      return n;
    },
    /** Don't count the time until the next frame. */
    pause() {
      last = null;
    },
  };
}
