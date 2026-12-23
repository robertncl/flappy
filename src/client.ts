import { createClock } from "./clock";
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

const clock = createClock();

function frame(now: number): void {
  // Hold the game (and its clock) while the level's textures are painted.
  if (!prepareLevel()) {
    clock.pause();
    requestAnimationFrame(frame);
    return;
  }
  const steps = clock.steps(now);
  for (let i = 0; i < steps; i++) update();
  render(steps > 0);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
