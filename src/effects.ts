import { BIRD_R, BIRD_X, DT, GRAVITY, MAX_FALL, PIPE_W, PLAY_H, gapCenterAt, type GameState } from "./engine";

/**
 * Cosmetic feedback: feathers when flapping, a sparkle burst per cleared pipe
 * and the bird's tumble after a crash. It only watches the game state and
 * never changes it, so gameplay, the bot and the simulation stay deterministic.
 */

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Rotation and its speed (rad, rad/s). */
  rot: number;
  spin: number;
  r: number;
  life: number;
  maxLife: number;
  gravity: number;
  color: string;
  kind: "feather" | "spark";
}

export interface Tumble {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  /** Where the fall ends: the ground, or the pipe the bird was above. */
  floor: number;
}

const FEATHERS = ["#ffd34e", "#f5b62f", "#fff3c4"];
/** Plenty for the busiest moment; a cap keeps the cost of a frame bounded. */
const MAX_PARTICLES = 60;

const spread = (n: number) => (Math.random() * 2 - 1) * n;

export function createEffects() {
  let particles: Particle[] = [];
  let tumble: Tumble | null = null;
  let game: GameState | null = null;
  let vy = 0;
  let score = 0;

  function emit(p: Omit<Particle, "life" | "rot">): void {
    if (particles.length < MAX_PARTICLES) particles.push({ ...p, life: p.maxLife, rot: spread(Math.PI) });
  }

  function feathers(n: number, y: number, speed: number): void {
    for (let i = 0; i < n; i++) {
      emit({
        kind: "feather", x: BIRD_X - 6 + spread(4), y: y + spread(5),
        vx: -40 + spread(speed), vy: spread(speed), gravity: 90, spin: spread(6),
        r: 3 + Math.random() * 2, maxLife: 0.5 + Math.random() * 0.4,
        color: FEATHERS[i % FEATHERS.length]!,
      });
    }
  }

  function sparkle(y: number): void {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      emit({
        kind: "spark", x: BIRD_X, y, vx: Math.cos(a) * 95 - 30, vy: Math.sin(a) * 95,
        gravity: 0, spin: 0, r: 2.2, maxLife: 0.4, color: "#fff3a8",
      });
    }
  }

  function crash(g: GameState): void {
    feathers(14, g.y, 130);
    const pipe = g.pipes.find((p) => p.x < BIRD_X + BIRD_R && p.x + PIPE_W > BIRD_X - BIRD_R);
    // Flying into a pipe's face bounces the bird back off it; anywhere past
    // that it is in the gap, and lands on the lower pipe.
    const inGap = pipe !== undefined && pipe.x <= BIRD_X;
    const floor = inGap ? gapCenterAt(pipe, g.level, g.t) + g.level.pipeGap / 2 : PLAY_H;
    tumble = {
      x: BIRD_X, y: g.y, vx: pipe && !inGap ? -70 : 0, vy: Math.min(g.vy, -160),
      angle: Math.max(-0.4, Math.min(1.1, g.vy / 520)),
      floor: Math.max(floor - BIRD_R, g.y),
    };
  }

  return {
    get particles(): readonly Particle[] {
      return particles;
    },
    /** The falling bird after a crash; null while it flies. */
    get tumble(): Readonly<Tumble> | null {
      return tumble;
    },
    /** Call after every simulation step. `calm` (reduced motion) turns all effects off. */
    update(g: GameState, playing: boolean, calm: boolean): void {
      if (g !== game || calm) {
        // A new attempt, or nothing to show: forget the old one's effects.
        game = g;
        particles = [];
        tumble = null;
        vy = g.vy;
        score = g.score;
        if (calm) return;
      }
      for (const p of particles) {
        p.life -= DT;
        p.vy += p.gravity * DT;
        p.x += p.vx * DT;
        p.y += p.vy * DT;
        p.rot += p.spin * DT;
      }
      particles = particles.filter((p) => p.life > 0);

      if (g.status === "dead") {
        if (!tumble) crash(g);
        const t = tumble!;
        if (t.y < t.floor || t.vy < 0) {
          t.vy = Math.min(t.vy + GRAVITY * DT, MAX_FALL);
          t.x += t.vx * DT;
          t.y = Math.min(t.y + t.vy * DT, t.floor);
          // Nose-dive, ending up on its back.
          t.angle = Math.min(t.angle + 9 * DT, Math.PI);
        } else {
          t.angle = Math.PI;
        }
      } else if (playing) {
        // Only a flap makes the bird rise faster than it did.
        if (g.vy < vy - 1) feathers(2, g.y, 35);
        if (g.score > score) sparkle(g.y);
      }
      vy = g.vy;
      score = g.score;
    },
  };
}

export const effects = createEffects();

/** The system's reduced-motion setting, kept current; null outside a browser (tests, sim). */
export const reducedMotion =
  typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : null;
