import { mulberry32 } from "../engine";
import type { LevelConfig } from "../levels";
import { groundPalette, paintGround } from "./ground";
import { paintHillLayer } from "./hills";
import { makeGrain, surface } from "./paint";
import { paintLip, paintPipeBody, pipePalette } from "./pipes";
import { paintCloud, paintSky } from "./sky";

/**
 * Procedural, per-level textures. Everything here is painted once, when
 * a level loads, into offscreen canvases; the renderer then only blits/tiles
 * them, which is cheaper per frame than the vector drawing it replaces.
 * Painting is seeded from the level, so a level always looks the same.
 */

export { TEX_SCALE, surface } from "./paint";
export { LIP_H, LIP_W } from "./pipes";
export { GROUND_LIP, GROUND_TILE } from "./ground";
export { HILL_H, HILL_PARALLAX, HILL_PERIOD } from "./hills";
export { CLOUD_H, CLOUD_W, paintMoon } from "./sky";

export interface LevelTextures {
  /** PIPE_W × PIPE_TILE, repeats vertically. */
  pipeBody: HTMLCanvasElement;
  /** LIP_W × LIP_H pipe cap. */
  lip: HTMLCanvasElement;
  /** GROUND_TILE × (GROUND_LIP + GROUND_H), repeats horizontally. */
  ground: HTMLCanvasElement;
  /** Back to front, HILL_PERIOD × HILL_H each; empty when the level has no hills. */
  hills: HTMLCanvasElement[];
  /** WIDTH × PLAY_H static sky backdrop. */
  sky: HTMLCanvasElement;
  /** CLOUD_W × CLOUD_H sprite variants (day levels only). */
  clouds: HTMLCanvasElement[];
}

/**
 * Paints a level's textures in small steps, so the caller can spread the work
 * over several frames. The painting order is part of each level's look, as
 * all the painters draw from one random sequence.
 */
export function* paintLevelTextures(lvl: LevelConfig): Generator<void, LevelTextures> {
  const rng = mulberry32(lvl.seed ^ 0x5bd1e995);
  const grainTile = yield* makeGrain(rng);
  yield;
  const style = lvl.pipeStyle ?? "glossy";
  const terrain = lvl.terrain ?? "meadow";
  const pipe = pipePalette(lvl);
  const pipeBody = rasterize(paintPipeBody(style, pipe, rng, grainTile));
  const lip = rasterize(paintLip(style, pipe, rng, grainTile));
  yield;
  const ground = rasterize(paintGround(terrain, groundPalette(lvl), rng, grainTile));
  yield;
  const hills: HTMLCanvasElement[] = [];
  for (let i = 0; lvl.hills && i < 3; i++) {
    const hill = paintHillLayer(lvl, terrain, i, rng, grainTile);
    yield;
    hills.push(rasterize(hill));
    yield;
  }
  const sky = paintSky(lvl, terrain, rng, grainTile);
  yield;
  rasterize(sky);
  yield;
  const clouds = lvl.dark ? [] : Array.from({ length: 4 }, () => rasterize(paintCloud(lvl, rng)));
  return { pipeBody, lip, ground, hills, sky, clouds };
}

let sink: CanvasRenderingContext2D | null = null;

/**
 * Browsers queue canvas drawing until the canvas is first read. Reading it
 * here keeps that cost in the painting step instead of the first frame of play.
 */
function rasterize(cv: HTMLCanvasElement): HTMLCanvasElement {
  sink ??= surface(1, 1)[1];
  sink.drawImage(cv, 0, 0, 1, 1);
  return cv;
}
