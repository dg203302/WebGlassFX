export interface SpringConfig {
  /** Pull towards the target. Higher is snappier. */
  stiffness: number;
  /** Friction. Lower values overshoot and wobble. */
  damping: number;
  mass: number;
}

export const SPRINGS = {
  /** General-purpose: quick, barely overshoots. */
  default: { stiffness: 170, damping: 22, mass: 1 },
  /** Follows the pointer smoothly. */
  follow: { stiffness: 220, damping: 26, mass: 1 },
  /** Jelly: overshoots and wobbles, for press/release. */
  jelly: { stiffness: 380, damping: 11, mass: 1 },
  /** Slow, no overshoot: fades. */
  fade: { stiffness: 60, damping: 18, mass: 1 },
} satisfies Record<string, SpringConfig>;

const MAX_STEP = 1 / 30; // never integrate more than this after a long frame
const SUB_STEP = 1 / 240;

/** A damped harmonic oscillator, integrated with fixed sub-steps for stability. */
export class Spring {
  value: number;
  target: number;
  velocity = 0;

  constructor(
    value: number,
    public config: SpringConfig = SPRINGS.default,
    /** Below this distance and speed the spring snaps to rest. */
    public precision = 0.001,
  ) {
    this.value = value;
    this.target = value;
  }

  get resting(): boolean {
    return this.value === this.target && this.velocity === 0;
  }

  /** Move instantly, with no animation. */
  jump(value: number): void {
    this.value = this.target = value;
    this.velocity = 0;
  }

  /** Advance by `dt` seconds. Returns true while still moving. */
  step(dt: number): boolean {
    if (this.resting) return false;
    const { stiffness, damping, mass } = this.config;
    let left = Math.min(dt, MAX_STEP);
    while (left > 0) {
      const h = Math.min(left, SUB_STEP);
      const force = -stiffness * (this.value - this.target) - damping * this.velocity;
      this.velocity += (force / mass) * h;
      this.value += this.velocity * h;
      left -= h;
    }
    if (Math.abs(this.velocity) < this.precision && Math.abs(this.value - this.target) < this.precision) {
      this.jump(this.target);
      return false;
    }
    return true;
  }
}
