/**
 * One requestAnimationFrame loop shared by every animated element.
 * It only runs while something is moving, so idle pages cost nothing.
 */
type Tick = (dt: number) => boolean; // return true to keep ticking

const active = new Set<Tick>();
let frame = 0;
let last = 0;

function loop(now: number): void {
  const dt = last ? (now - last) / 1000 : 1 / 60;
  last = now;
  for (const tick of Array.from(active)) {
    if (!tick(dt)) active.delete(tick);
  }
  if (active.size) {
    frame = requestAnimationFrame(loop);
  } else {
    frame = 0;
    last = 0;
  }
}

/** Run `tick` every frame until it returns false. Adding the same function twice is a no-op. */
export function startTicking(tick: Tick): void {
  active.add(tick);
  if (!frame) frame = requestAnimationFrame(loop);
}

export function stopTicking(tick: Tick): void {
  active.delete(tick);
}
