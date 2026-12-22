import { DT } from "./engine";
import { setupInput } from "./input";
import { initRenderer, render } from "./render";
import { update } from "./state";

const canvas = document.querySelector<HTMLCanvasElement>("#game")!;
initRenderer(canvas);
setupInput({
  canvas,
  slider: document.querySelector<HTMLInputElement>("#difficulty")!,
  sliderOutput: document.querySelector<HTMLOutputElement>("#difficulty-name")!,
  sliderLabel: document.querySelector<HTMLElement>("#difficulty-label")!,
  languageSelect: document.querySelector<HTMLSelectElement>("#language")!,
});

// --- main loop: fixed-timestep simulation, render after updates ------------

/** Timestamp of the previous frame; null restarts the clock at the next one. */
let last: number | null = null;
let acc = 0;

function frame(now: number): void {
  acc += Math.min((now - (last ?? now)) / 1000, 0.25);
  last = now;
  let updated = false;
  while (acc >= DT) {
    update();
    acc -= DT;
    updated = true;
  }
  // Painting a level's textures stalls the frame. Don't count that time as
  // play, or the game would lurch forward to catch up.
  if (render(updated)) last = null;
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
