import { describe, expect, test } from "bun:test";
import { createClock } from "../src/clock";

/** Steps run on each frame of `seconds` at `hz`, with timestamps rounded to `quantum` ms. */
function run(hz: number, quantum: number, seconds = 60): number[] {
  const clock = createClock();
  return Array.from({ length: Math.round(hz * seconds) }, (_, i) =>
    clock.steps(Math.round((i * 1000) / hz / quantum) * quantum),
  ).slice(1); // the first frame only starts the clock
}
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

describe("frame clock", () => {
  for (const quantum of [0.1, 1]) {
    test(`60 Hz runs exactly one step per frame (${quantum} ms timestamps)`, () => {
      expect(new Set(run(60, quantum))).toEqual(new Set([1]));
    });

    test(`120 Hz runs a step on every second frame (${quantum} ms timestamps)`, () => {
      const steps = run(120, quantum);
      expect(steps.every((n, i) => n === i % 2)).toBe(true);
    });

    test(`59.94 Hz only rarely corrects its pace (${quantum} ms timestamps)`, () => {
      expect(run(59.94, quantum).filter((n) => n !== 1).length).toBeLessThanOrEqual(4);
    });
  }

  test("the game keeps real time at any refresh rate", () => {
    for (const hz of [30, 50, 58, 59.94, 60, 62, 75, 90, 111, 120, 130, 144, 165, 240]) {
      for (const quantum of [0.1, 1]) {
        expect(Math.abs(sum(run(hz, quantum)) - 3600)).toBeLessThanOrEqual(4);
      }
    }
  });

  test("a dropped frame is made up for, a long stall only up to 0.25 s", () => {
    const clock = createClock();
    clock.steps(0);
    expect(clock.steps(33.3)).toBe(2);
    expect(clock.steps(10_000)).toBe(15);
  });

  test("paused time is not simulated", () => {
    const clock = createClock();
    clock.steps(0);
    clock.pause();
    expect(clock.steps(5000)).toBe(0);
    expect(clock.steps(5016.7)).toBe(1);
  });
});
