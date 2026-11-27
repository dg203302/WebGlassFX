import { support } from './support.js';
import { startTicking, stopTicking } from './ticker.js';

export type BubblePalette = 'ios7' | 'sunset' | 'ocean' | 'aurora' | 'light';

export interface BubblesOptions {
  /** A built-in palette, or your own: `{ background: [top, bottom], colors: [...] }`. Default 'ios7'. */
  palette?: BubblePalette | { background: [string, string]; colors: string[]; light?: boolean };
  /** Number of bubbles. Default: about one per 22 000 px² (16–40). */
  count?: number;
  /** Drift speed multiplier. Default 1; 0 = still. */
  speed?: number;
  /** How far bubbles shift with the pointer / device tilt, 0–2. Default 1; 0 = off. */
  parallax?: number;
  /** Bubble size multiplier. Default 1. */
  size?: number;
  /** Same seed, same layout. Default: random. */
  seed?: number;
}

export interface SnapshotOptions {
  /** Output size in px. Default: the element's size × device pixel ratio. */
  width?: number;
  height?: number;
  /** Image type. Default 'image/png'. */
  type?: 'image/png' | 'image/jpeg' | 'image/webp';
  /** Quality for jpeg/webp, 0–1. */
  quality?: number;
}

export interface BubblesInstance {
  readonly canvas: HTMLCanvasElement;
  readonly container: HTMLElement;
  /** The current options, e.g. to save or export them. */
  readonly options: Readonly<BubblesOptions>;
  update(options: BubblesOptions): void;
  /**
   * Renders the current scene at any size and returns it as a data URL, e.g.
   * to download a wallpaper. Returns null where canvas is unavailable.
   */
  snapshot(options?: SnapshotOptions): string | null;
  pause(): void;
  play(): void;
  destroy(): void;
}

export const BUBBLE_PALETTES: Record<BubblePalette, { background: [string, string]; colors: string[]; light?: boolean }> = {
  ios7: { background: ['#0a1838', '#2b0f4c'], colors: ['#2fd3ff', '#4f7bff', '#a55cff', '#ff6fb5', '#ffae5c', '#4dffd2'] },
  sunset: { background: ['#2a0b33', '#4d1022'], colors: ['#ff5f7e', '#ff9aa8', '#ffc371', '#ff7a45', '#ffd86b'] },
  ocean: { background: ['#021a2d', '#063a52'], colors: ['#00c6ff', '#1f6bff', '#5ef2d6', '#9be7ff', '#3aa0ff'] },
  aurora: { background: ['#05121f', '#0b2b2c'], colors: ['#7cff9e', '#45e3c0', '#9b6bff', '#38cfff', '#d4ff7a'] },
  light: { background: ['#eaf2ff', '#fdeef7'], colors: ['#8ec5ff', '#c3a6ff', '#ffb3d1', '#ffd8a8', '#9ff0dd'], light: true },
};

/** One bubble, in normalised units: x/y are 0–1 of the area, r is a fraction of its shorter side. */
export interface Bubble {
  x: number;
  y: number;
  r: number;
  /** 0 = far (small, soft, slow), 1 = near (big, crisp, fast, more parallax). */
  z: number;
  color: string;
  alpha: number;
  vx: number;
  vy: number;
  phase: number;
}

/** Small deterministic PRNG (mulberry32), so a seed always gives the same layout. */
function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Lays out the bubbles. Pure, so it can be tested and reproduced with a seed. */
export function createBubbles(count: number, colors: string[], seed: number, size = 1): Bubble[] {
  const rand = random(seed);
  const list: Bubble[] = [];
  for (let i = 0; i < count; i++) {
    const z = rand() ** 1.6; // more far bubbles than near ones, like real bokeh
    const angle = rand() * Math.PI * 2;
    const speed = 0.004 + z * 0.012;
    list.push({
      x: rand(),
      y: rand(),
      r: (0.05 + z * 0.17 + rand() * 0.05) * size,
      z,
      color: colors[Math.floor(rand() * colors.length)] ?? '#ffffff',
      alpha: 0.18 + rand() * 0.22 + z * 0.15,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 0.003, // a gentle overall rise
      phase: rand() * Math.PI * 2,
    });
  }
  // Far ones first, so near bubbles draw on top.
  return list.sort((a, b) => a.z - b.z);
}

function withAlpha(color: string, alpha: number): string {
  const a = Math.max(0, Math.min(1, alpha));
  const hex = color.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    const h = hex[1].length === 3 ? hex[1].replace(/./g, (c) => c + c) : hex[1];
    const n = parseInt(h, 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
  }
  // Any other CSS colour: let the browser mix it.
  return `color-mix(in srgb, ${color} ${a * 100}%, transparent)`;
}

/**
 * Paints an animated bokeh-bubble background, like the iOS 7 wallpaper, behind
 * an element's content. Bubbles drift at different depths and shift with the
 * pointer or device tilt (parallax). It pauses while off-screen and stays still
 * for users who prefer reduced motion. Glass on top of it looks its best.
 *
 * @example
 * glassBubbles('#hero', { palette: 'ios7' });
 */
export function glassBubbles(target: HTMLElement | string, options: BubblesOptions = {}): BubblesInstance {
  const found = typeof target === 'string' ? document.querySelector<HTMLElement>(target) : target;
  if (!found) throw new Error(`[webglassfx] glassBubbles: no element matches "${String(target)}".`);
  const container: HTMLElement = found;
  const doc = container.ownerDocument;
  const win = doc.defaultView ?? window;

  const canvas = doc.createElement('canvas');
  canvas.className = 'wgfx-bubbles__canvas';
  canvas.setAttribute('aria-hidden', 'true');
  container.classList.add('wgfx-bubbles');
  container.prepend(canvas);
  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = canvas.getContext('2d');
  } catch {
    ctx = null;
  }

  let opts: BubblesOptions = {};
  let usedSeed: number | undefined;
  let palette = BUBBLE_PALETTES.ios7;
  let bubbles: Bubble[] = [];
  let width = 0;
  let height = 0;
  let scale = 1;
  let time = 0;
  let playing = true;
  let visible = true;
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 }; // −1…1, smoothed towards the target

  function resolvePalette(): void {
    const p = opts.palette ?? 'ios7';
    palette = typeof p === 'string' ? (BUBBLE_PALETTES[p] ?? BUBBLE_PALETTES.ios7) : p;
  }

  function layout(): void {
    const count = opts.count ?? Math.round(Math.min(40, Math.max(16, (width * height) / 22000)));
    usedSeed = opts.seed ?? usedSeed ?? Math.floor(Math.random() * 1e9);
    bubbles = createBubbles(count, palette.colors, usedSeed, opts.size ?? 1);
  }

  function resize(): void {
    const rect = container.getBoundingClientRect();
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    // Bubbles are soft, so a modest resolution looks identical and is much cheaper.
    scale = Math.min(win.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    if (!bubbles.length) layout();
    draw();
  }

  function draw(): void {
    if (ctx) paint(ctx, width, height, scale);
  }

  /** Draws the scene for a width × height area (CSS px) at a pixel scale. */
  function paint(c: CanvasRenderingContext2D, width: number, height: number, scale: number): void {
    c.setTransform(scale, 0, 0, scale, 0, 0);
    const bg = c.createLinearGradient(0, 0, width * 0.3, height);
    bg.addColorStop(0, palette.background[0]);
    bg.addColorStop(1, palette.background[1]);
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = bg;
    c.fillRect(0, 0, width, height);

    // Light backgrounds mix normally; dark ones glow additively, like light through a lens.
    c.globalCompositeOperation = palette.light ? 'source-over' : 'lighter';
    const unit = Math.min(width, height);
    const strength = opts.parallax ?? 1;

    for (const b of bubbles) {
      const r = b.r * unit;
      const wobbleX = Math.sin(time * 0.35 + b.phase) * 0.012;
      const wobbleY = Math.cos(time * 0.28 + b.phase) * 0.012;
      const shift = strength * (8 + b.z * 46);
      // Wrap around with room for the radius, so bubbles never pop in at an edge.
      const spanX = width + r * 2;
      const spanY = height + r * 2;
      const x = ((((b.x + wobbleX) * width + pointer.x * shift + r) % spanX) + spanX) % spanX - r;
      const y = ((((b.y + wobbleY) * height + pointer.y * shift + r) % spanY) + spanY) % spanY - r;

      // Near bubbles have a crisp, brighter rim (iOS 7 bokeh); far ones are soft discs.
      const soft = 1 - b.z;
      const g = c.createRadialGradient(x - r * 0.25, y - r * 0.3, 0, x, y, r);
      g.addColorStop(0, withAlpha(b.color, b.alpha * 0.75));
      g.addColorStop(0.55, withAlpha(b.color, b.alpha * 0.5));
      g.addColorStop(Math.min(0.97, 0.84 + b.z * 0.1), withAlpha(b.color, b.alpha * (0.55 + b.z * 0.45)));
      g.addColorStop(1, withAlpha(b.color, soft * b.alpha * 0.15));
      c.fillStyle = g;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
    }
    c.globalCompositeOperation = 'source-over';
  }

  function tick(dt: number): boolean {
    if (!playing || !visible) return false;
    const speed = opts.speed ?? 1;
    time += dt;
    for (const b of bubbles) {
      b.x += b.vx * speed * dt;
      b.y += b.vy * speed * dt;
    }
    // Ease the parallax towards the pointer.
    const k = 1 - Math.exp(-dt * 4);
    pointer.x += (pointer.tx - pointer.x) * k;
    pointer.y += (pointer.ty - pointer.y) * k;
    draw();
    return true;
  }

  const animated = () => !support.prefersReducedMotion();
  const run = () => {
    if (animated() && playing && visible) startTicking(tick);
  };

  // ---------- Inputs ----------
  const onPointer = (e: PointerEvent) => {
    if (!(opts.parallax ?? 1)) return;
    pointer.tx = (e.clientX / (win.innerWidth || 1)) * 2 - 1;
    pointer.ty = (e.clientY / (win.innerHeight || 1)) * 2 - 1;
  };
  const onTilt = (e: DeviceOrientationEvent) => {
    if (!(opts.parallax ?? 1) || e.gamma === null || e.beta === null) return;
    pointer.tx = Math.max(-1, Math.min(1, e.gamma / 30));
    pointer.ty = Math.max(-1, Math.min(1, (e.beta - 45) / 30));
  };
  if (animated()) {
    win.addEventListener('pointermove', onPointer, { passive: true });
    win.addEventListener('deviceorientation', onTilt);
  }

  const resizeObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => resize()) : null;
  resizeObserver?.observe(container);
  const io =
    typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver(([entry]) => {
          visible = entry?.isIntersecting ?? true;
          run();
        })
      : null;
  io?.observe(container);

  opts = { ...options };
  resolvePalette();
  resize();
  run();

  return {
    canvas,
    container,
    get options() {
      return { ...opts, seed: usedSeed };
    },
    snapshot(o = {}) {
      const dpr = win.devicePixelRatio || 1;
      const w = Math.max(1, Math.round(o.width ?? width * dpr));
      const h = Math.max(1, Math.round(o.height ?? height * dpr));
      const out = doc.createElement('canvas');
      out.width = w;
      out.height = h;
      let c: CanvasRenderingContext2D | null = null;
      try {
        c = out.getContext('2d');
      } catch {
        c = null;
      }
      if (!c) return null;
      // Same scene, laid out for the new size (positions and radii are relative).
      paint(c, w, h, 1);
      return out.toDataURL(o.type ?? 'image/png', o.quality);
    },
    update(next) {
      // Only re-scatter when the layout really changes; speed/parallax keep bubbles where they are.
      const layoutKey = (o: BubblesOptions) => JSON.stringify([o.count, o.seed, o.size, o.palette]);
      const before = layoutKey(opts);
      opts = { ...opts, ...next };
      const relayout = layoutKey(opts) !== before;
      resolvePalette();
      if (relayout) layout();
      draw();
      run();
    },
    pause() {
      playing = false;
    },
    play() {
      playing = true;
      run();
    },
    destroy() {
      stopTicking(tick);
      resizeObserver?.disconnect();
      io?.disconnect();
      win.removeEventListener('pointermove', onPointer);
      win.removeEventListener('deviceorientation', onTilt);
      canvas.remove();
      container.classList.remove('wgfx-bubbles');
    },
  };
}
