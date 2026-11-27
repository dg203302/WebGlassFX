import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { glass, support } from '../src';
import { lensProfile, NEUTRAL, radialData, rippleProfile } from '../src/core/displacement';
import { resolveAnimate } from '../src/core/motion';
import { Spring, SPRINGS } from '../src/core/spring';

// ---------- Deterministic animation frames ----------

let queue: FrameRequestCallback[] = [];
let now = 0;

function frames(n = 1, ms = 16): void {
  for (let i = 0; i < n; i++) {
    now += ms;
    const run = queue;
    queue = [];
    for (const cb of run) cb(now);
  }
}

/** Run frames until nothing is scheduled (everything settled). */
function settle(max = 2000): void {
  for (let i = 0; i < max && queue.length; i++) frames();
}

beforeEach(() => {
  queue = [];
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => queue.push(cb));
  vi.stubGlobal('cancelAnimationFrame', () => {});
});

afterEach(() => {
  settle();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// ---------- Springs ----------

describe('Spring', () => {
  it('reaches its target and comes to rest', () => {
    const s = new Spring(0);
    s.target = 10;
    let steps = 0;
    while (s.step(1 / 60) && steps < 1000) steps++;
    expect(s.value).toBe(10);
    expect(s.resting).toBe(true);
    expect(steps).toBeLessThan(200);
  });

  it('overshoots with the jelly config', () => {
    const s = new Spring(0, SPRINGS.jelly);
    s.target = 1;
    let max = 0;
    while (s.step(1 / 60)) max = Math.max(max, s.value);
    expect(max).toBeGreaterThan(1.1);
  });

  it('does not overshoot with the fade config', () => {
    const s = new Spring(0, SPRINGS.fade);
    s.target = 1;
    let max = 0;
    while (s.step(1 / 60)) max = Math.max(max, s.value);
    expect(max).toBeLessThanOrEqual(1);
  });

  it('jump() moves instantly and rests', () => {
    const s = new Spring(0);
    s.jump(5);
    expect(s.value).toBe(5);
    expect(s.step(1 / 60)).toBe(false);
  });

  it('stays stable after a very long frame', () => {
    const s = new Spring(0, SPRINGS.jelly);
    s.target = 1;
    s.step(5); // e.g. a background tab
    expect(Number.isFinite(s.value)).toBe(true);
    expect(Math.abs(s.value)).toBeLessThan(3);
  });
});

// ---------- Options ----------

describe('resolveAnimate()', () => {
  it('turns everything on with true', () => {
    expect(resolveAnimate(true)).toEqual({ highlight: true, tilt: 6, press: 0.06, lens: true, ripple: true });
  });

  it('turns only the named effects on with an object', () => {
    expect(resolveAnimate({ tilt: 10, press: true })).toEqual({ highlight: false, tilt: 10, press: 0.06, lens: false, ripple: false });
  });

  it('is off for false or undefined', () => {
    expect(resolveAnimate(false)).toBeNull();
    expect(resolveAnimate(undefined)).toBeNull();
  });
});

// ---------- Radial maps ----------

describe('radialData()', () => {
  const N = 64;
  const lens = radialData(N, lensProfile);
  const px = (data: Uint8ClampedArray, x: number, y: number) => {
    const i = (y * N + x) * 4;
    return { r: data[i], g: data[i + 1], a: data[i + 3] };
  };

  it('is transparent outside the circle', () => {
    expect(px(lens, 0, 0).a).toBe(0);
  });

  it('lens samples towards the centre', () => {
    // right of centre → sample to the left (r < 128)
    expect(px(lens, 48, 32).r).toBeLessThan(NEUTRAL);
    expect(px(lens, 16, 32).r).toBeGreaterThan(NEUTRAL);
    expect(px(lens, 32, 48).g).toBeLessThan(NEUTRAL);
  });

  it('ripple pushes outwards near the rim and is calm in the middle', () => {
    const ripple = radialData(N, rippleProfile);
    expect(px(ripple, 58, 32).r).toBeGreaterThan(NEUTRAL + 60);
    expect(Math.abs(px(ripple, 36, 32).r - NEUTRAL)).toBeLessThan(2);
  });
});

// ---------- Motion on elements ----------

describe('animate', () => {
  let el: HTMLElement;
  const v = (name: string) => el.style.getPropertyValue(name);
  const num = (name: string) => parseFloat(v(name));
  const pointer = (type: string, u: number, w = 200, h = 100) =>
    el.dispatchEvent(new PointerEvent(type, { clientX: u * w, clientY: 0.5 * h, bubbles: true }));

  beforeEach(() => {
    document.head.innerHTML = '';
    document.body.innerHTML = '<div id="card"></div>';
    el = document.getElementById('card')!;
    el.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 100, right: 200, bottom: 100, x: 0, y: 0, toJSON() {} });
  });

  it('does nothing to plain glass elements', () => {
    glass(el, { preset: 'frosted' });
    expect(el.hasAttribute('data-wgfx-motion')).toBe(false);
    expect(v('--wgfx-rx')).toBe('');
  });

  it('tilts and lights towards the pointer, then settles back', () => {
    glass(el, { animate: { tilt: 10, highlight: true } });
    expect(el.hasAttribute('data-wgfx-motion')).toBe(true);

    pointer('pointermove', 1); // right edge
    frames(60);
    expect(num('--wgfx-ry')).toBeCloseTo(10, 0);
    expect(num('--wgfx-mx')).toBeCloseTo(100, 0);
    expect(num('--wgfx-glow')).toBeCloseTo(1, 1);
    expect(v('--wgfx-light-angle-live')).not.toBe('');

    pointer('pointerleave', 1);
    settle();
    expect(num('--wgfx-ry')).toBe(0);
    expect(num('--wgfx-glow')).toBe(0);
  });

  it('squishes on press and springs back on release', () => {
    glass(el, { animate: { press: 0.1 } });
    pointer('pointerdown', 0.5);
    frames(60);
    expect(num('--wgfx-sx')).toBeGreaterThan(1.03);
    expect(num('--wgfx-sy')).toBeLessThan(0.93);

    pointer('pointerup', 0.5);
    settle();
    expect(num('--wgfx-sx')).toBe(1);
    expect(num('--wgfx-sy')).toBe(1);
  });

  it('stops requesting frames once everything is at rest', () => {
    glass(el, { animate: true });
    pointer('pointermove', 0.8);
    pointer('pointerdown', 0.8);
    pointer('pointerup', 0.8);
    pointer('pointerleave', 0.8);
    frames(400);
    expect(queue).toHaveLength(0);
  });

  it('can be turned off with update()', () => {
    const g = glass(el, { animate: { tilt: 10 } });
    g.update({ animate: false });
    pointer('pointermove', 1);
    settle();
    expect(num('--wgfx-ry')).toBe(0);
  });

  it('is disabled when the user prefers reduced motion', () => {
    vi.spyOn(support, 'prefersReducedMotion').mockReturnValue(true);
    glass(el, { animate: true });
    pointer('pointermove', 1);
    settle();
    expect(num('--wgfx-ry') || 0).toBe(0);
  });

  it('destroy() removes listeners and every motion property', () => {
    const g = glass(el, { animate: true });
    pointer('pointermove', 1);
    frames(5);
    g.destroy();
    pointer('pointermove', 0);
    settle();
    expect(el.hasAttribute('data-wgfx-motion')).toBe(false);
    for (const p of ['--wgfx-rx', '--wgfx-ry', '--wgfx-mx', '--wgfx-glow', '--wgfx-sx', '--wgfx-opacity', '--wgfx-light-angle-live']) {
      expect(v(p)).toBe('');
    }
  });
});

describe('enter() / exit()', () => {
  let el: HTMLElement;
  beforeEach(() => {
    document.body.innerHTML = '<div id="t"></div>';
    el = document.getElementById('t')!;
  });

  it('fades in from transparent and resolves when done', async () => {
    const g = glass(el);
    let done = false;
    const p = g.enter().then(() => (done = true));
    frames(1);
    expect(parseFloat(el.style.getPropertyValue('--wgfx-opacity'))).toBeLessThan(0.5);
    settle();
    await p;
    expect(done).toBe(true);
    expect(el.style.getPropertyValue('--wgfx-opacity')).toBe('1');
  });

  it('fades out', async () => {
    const g = glass(el);
    const p = g.exit();
    settle();
    await p;
    expect(el.style.getPropertyValue('--wgfx-opacity')).toBe('0');
  });

  it('plays automatically with animate.enter', () => {
    glass(el, { animate: { enter: true } });
    frames(1);
    expect(parseFloat(el.style.getPropertyValue('--wgfx-opacity'))).toBeLessThan(0.5);
  });

  it('jumps straight to the end with reduced motion', async () => {
    vi.spyOn(support, 'prefersReducedMotion').mockReturnValue(true);
    await glass(el).exit();
    expect(el.style.getPropertyValue('--wgfx-opacity')).toBe('0');
  });
});

describe('morph()', () => {
  it('springs the size from old to new, then hands layout back to CSS', async () => {
    document.body.innerHTML = '<div id="m" style="width: 50%"></div>';
    const el = document.getElementById('m')!;
    // happy-dom has no layout: fake sizes that follow the "open" class.
    Object.defineProperty(el, 'offsetWidth', { get: () => (el.style.width.endsWith('px') ? parseFloat(el.style.width) : el.classList.contains('open') ? 300 : 100) });
    Object.defineProperty(el, 'offsetHeight', { get: () => (el.style.height.endsWith('px') ? parseFloat(el.style.height) : el.classList.contains('open') ? 200 : 50) });

    const g = glass(el);
    const p = g.morph(() => el.classList.add('open'));
    expect(el.style.width).toBe('100px'); // starts at the old size
    frames(8);
    const mid = parseFloat(el.style.width);
    expect(mid).toBeGreaterThan(100);
    expect(mid).toBeLessThan(300);
    settle();
    await p;
    expect(el.style.width).toBe('50%'); // original inline value restored
    expect(el.style.height).toBe('');
  });

  it('just runs the change when nothing changes size', async () => {
    document.body.innerHTML = '<div id="m"></div>';
    const el = document.getElementById('m')!;
    const change = vi.fn();
    await glass(el).morph(change);
    expect(change).toHaveBeenCalledOnce();
  });
});
