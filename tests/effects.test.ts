import { describe, expect, test } from "bun:test";
import { createBot } from "../src/bot";
import { createEffects } from "../src/effects";
import { BIRD_R, PLAY_H, createGame, step } from "../src/engine";

/** Fly level `i` with the bot (or never flapping), running effects alongside. */
function play(i: number, bot: boolean, calm = false) {
  const g = createGame(i);
  const fx = createEffects();
  const fly = createBot();
  let most = 0;
  fx.update(g, true, calm);
  while (g.status === "playing") {
    step(g, bot && fly(g));
    fx.update(g, true, calm);
    most = Math.max(most, fx.particles.length);
  }
  return { g, fx, most };
}

describe("effects", () => {
  test("flapping and scoring emit a bounded number of particles", () => {
    const { most } = play(14, true);
    expect(most).toBeGreaterThan(8);
    expect(most).toBeLessThanOrEqual(60);
  });

  test("watching a game never changes it", () => {
    const { g } = play(7, true);
    const plain = createGame(7);
    const fly = createBot();
    while (plain.status === "playing") step(plain, fly(plain));
    expect(g).toEqual(plain);
  });

  test("a crashed bird comes to rest on the ground and the feathers fade", () => {
    const { g, fx } = play(0, false);
    expect(g.status).toBe("dead");
    expect(fx.particles.length).toBeGreaterThan(0);
    for (let i = 0; i < 120; i++) fx.update(g, false, false);
    expect(fx.tumble!.y).toBe(PLAY_H - BIRD_R);
    expect(fx.particles.length).toBe(0);
  });

  test("a bird that crashes inside a gap lands on the lower pipe", () => {
    const g = createGame(0);
    const lip = g.pipes[0]!.baseCenter + g.level.pipeGap / 2;
    g.pipes[0]!.x = 90; // around the bird
    g.y = lip - 60;
    g.status = "dead";
    const fx = createEffects();
    for (let i = 0; i < 120; i++) fx.update(g, false, false);
    expect(fx.tumble!.y).toBeCloseTo(lip - BIRD_R);
  });

  test("a new attempt starts clean", () => {
    const { fx } = play(0, false);
    fx.update(createGame(0), true, false);
    expect(fx.tumble).toBeNull();
    expect(fx.particles.length).toBe(0);
  });

  test("reduced motion turns effects off", () => {
    const { fx, most } = play(0, false, true);
    expect(most).toBe(0);
    expect(fx.tumble).toBeNull();
  });
});
