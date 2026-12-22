import { DT } from "./engine";
import { setupInput } from "./input";
import { initRenderer, prepareLevel, render } from "./render";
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
  // Hold the game (and its clock) while the level's textures are painted.
  if (!prepareLevel()) {
    last = null;
    requestAnimationFrame(frame);
    return;
  }
  acc += Math.min((now - (last ?? now)) / 1000, 0.25);
  last = now;
  let updated = false;
  while (acc >= DT) {
    update();
    acc -= DT;
    updated = true;
  }
  render(updated);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
