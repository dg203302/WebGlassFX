import type { LiquidController } from './liquid.js';
import { Spring, SPRINGS, type SpringConfig } from './spring.js';
import { support } from './support.js';
import { startTicking, stopTicking } from './ticker.js';
import type { AnimateOptions } from './types.js';

export const MOTION_ATTR = 'data-wgfx-motion';

/** CSS custom properties the motion layer writes (all removed on destroy). */
const VARS = {
  mx: '--wgfx-mx',
  my: '--wgfx-my',
  glow: '--wgfx-glow',
  light: '--wgfx-light-angle-live',
  rx: '--wgfx-rx',
  ry: '--wgfx-ry',
  sx: '--wgfx-sx',
  sy: '--wgfx-sy',
  opacity: '--wgfx-opacity',
} as const;

export interface ResolvedAnimate {
  highlight: boolean;
  tilt: number; // max degrees, 0 = off
  press: number; // squish amount, 0 = off
  lens: boolean;
  ripple: boolean;
}

export function resolveAnimate(value: boolean | AnimateOptions | undefined): ResolvedAnimate | null {
  if (!value) return null;
  const o: AnimateOptions = value === true ? {} : value;
  const all = value === true;
  const pick = (v: boolean | number | undefined, fallback: number) =>
    v === undefined ? (all ? fallback : 0) : v === true ? fallback : v === false ? 0 : v;
  return {
    highlight: o.highlight ?? all,
    tilt: pick(o.tilt, 6),
    press: pick(o.press, 0.06),
    lens: o.lens ?? all,
    ripple: o.ripple ?? all,
  };
}

export interface MotionHost {
  element: HTMLElement;
  liquid(): LiquidController | null;
  /** The resting light direction in degrees (from the `lightAngle` option). */
  lightAngle(): number;
}

export interface Motion {
  configure(options: ResolvedAnimate | null, spring?: Partial<SpringConfig>): void;
  enter(): Promise<void>;
  exit(): Promise<void>;
  morph(change: () => void): Promise<void>;
  destroy(): void;
}

/** Unit vector pointing from the centre towards where the light is, for a CSS gradient angle. */
const lightVector = (deg: number) => {
  const r = (deg * Math.PI) / 180;
  return { x: -Math.sin(r), y: Math.cos(r) };
};
const vectorToAngle = (x: number, y: number) => (Math.atan2(-x, y) * 180) / Math.PI;

export function createMotion(host: MotionHost): Motion {
  const { element } = host;
  const reduced = () => support.prefersReducedMotion();

  let opts: ResolvedAnimate | null = null;
  let follow: SpringConfig = SPRINGS.follow;

  const base = lightVector(host.lightAngle());
  const s = {
    mx: new Spring(50, follow, 0.01),
    my: new Spring(0, follow, 0.01),
    glow: new Spring(0, SPRINGS.default),
    lx: new Spring(base.x, follow),
    ly: new Spring(base.y, follow),
    rx: new Spring(0, follow, 0.01),
    ry: new Spring(0, follow, 0.01),
    sx: new Spring(1, SPRINGS.jelly, 0.0005),
    sy: new Spring(1, SPRINGS.jelly, 0.0005),
    opacity: new Spring(1, SPRINGS.default),
    strength: new Spring(1, SPRINGS.default),
    lensX: new Spring(0, follow, 0.1),
    lensY: new Spring(0, follow, 0.1),
    lensK: new Spring(0, SPRINGS.default),
    rippleR: new Spring(0, SPRINGS.fade, 0.5),
    rippleK: new Spring(0, SPRINGS.fade),
    w: new Spring(0, SPRINGS.default, 0.1),
    h: new Spring(0, SPRINGS.default, 0.1),
  };

  let ripple = { x: 0, y: 0 };
  let morphing: { resolve: () => void; extraW: number; extraH: number; prevW: string; prevH: string } | null = null;
  let pending: { springs: Spring[]; resolve: () => void } | null = null;
  let pressed = false;

  function write(): void {
    const st = element.style;
    st.setProperty(VARS.mx, `${s.mx.value}%`);
    st.setProperty(VARS.my, `${s.my.value}%`);
    st.setProperty(VARS.glow, String(Math.max(0, s.glow.value)));
    // Only override the rim light while it is actually following the pointer.
    if (opts?.highlight || !s.lx.resting || !s.ly.resting) {
      st.setProperty(VARS.light, `${vectorToAngle(s.lx.value, s.ly.value)}deg`);
    } else {
      st.removeProperty(VARS.light);
    }
    st.setProperty(VARS.rx, `${s.rx.value}deg`);
    st.setProperty(VARS.ry, `${s.ry.value}deg`);
    st.setProperty(VARS.sx, String(s.sx.value));
    st.setProperty(VARS.sy, String(s.sy.value));
    st.setProperty(VARS.opacity, String(Math.min(1, Math.max(0, s.opacity.value))));

    const liquid = host.liquid();
    if (liquid) {
      liquid.setStrength(Math.max(0, s.strength.value));
      const size = Math.min(element.offsetWidth, element.offsetHeight) * 0.95;
      liquid.setOverlay('lens', { x: s.lensX.value, y: s.lensY.value, size, strength: s.lensK.value });
      liquid.setOverlay('ripple', { x: ripple.x, y: ripple.y, size: s.rippleR.value * 2, strength: s.rippleK.value });
    }
    if (morphing) {
      st.width = `${s.w.value - morphing.extraW}px`;
      st.height = `${s.h.value - morphing.extraH}px`;
    }
  }

  function tick(dt: number): boolean {
    let moving = false;
    for (const spring of Object.values(s)) if (spring.step(dt)) moving = true;
    write();
    if (morphing && s.w.resting && s.h.resting) finishMorph();
    if (pending && pending.springs.every((sp) => sp.resting)) {
      const done = pending.resolve;
      pending = null;
      done();
    }
    return moving;
  }

  const run = () => startTicking(tick);

  // ---------- Pointer ----------

  function local(e: PointerEvent) {
    const rect = element.getBoundingClientRect();
    const u = (e.clientX - rect.left) / (rect.width || 1);
    const v = (e.clientY - rect.top) / (rect.height || 1);
    return { u, v, x: u * element.offsetWidth, y: v * element.offsetHeight };
  }

  function onMove(e: PointerEvent): void {
    if (!opts) return;
    const p = local(e);
    if (opts.highlight) {
      s.mx.target = p.u * 100;
      s.my.target = p.v * 100;
      s.glow.target = 1;
      const dx = p.u - 0.5;
      const dy = p.v - 0.5;
      const len = Math.hypot(dx, dy) || 1;
      s.lx.target = dx / len;
      s.ly.target = dy / len;
    }
    if (opts.tilt) {
      s.rx.target = -(p.v - 0.5) * 2 * opts.tilt;
      s.ry.target = (p.u - 0.5) * 2 * opts.tilt;
    }
    if (opts.lens && host.liquid()) {
      if (s.lensK.target === 0) {
        // Appear where the pointer is instead of sliding in from a corner.
        s.lensX.jump(p.x);
        s.lensY.jump(p.y);
      }
      s.lensX.target = p.x;
      s.lensY.target = p.y;
      s.lensK.target = 1;
    }
    run();
  }

  function release(): void {
    if (!pressed) return;
    pressed = false;
    s.sx.target = 1;
    s.sy.target = 1;
    run();
  }

  function onLeave(): void {
    const b = lightVector(host.lightAngle());
    s.glow.target = 0;
    s.lx.target = b.x;
    s.ly.target = b.y;
    s.rx.target = 0;
    s.ry.target = 0;
    s.lensK.target = 0;
    release();
    run();
  }

  function onDown(e: PointerEvent): void {
    if (!opts) return;
    if (opts.press) {
      pressed = true;
      // Liquid squish: wider and flatter, then wobble back on release.
      s.sx.target = 1 + opts.press * 0.6;
      s.sy.target = 1 - opts.press;
    }
    if (opts.ripple) {
      const p = local(e);
      if (host.liquid()) {
        ripple = { x: p.x, y: p.y };
        s.rippleR.jump(0);
        s.rippleK.jump(1);
        s.rippleR.target = Math.hypot(element.offsetWidth, element.offsetHeight);
        s.rippleK.target = 0;
      } else {
        // Without refraction, a ripple is a flash of light from the touch point.
        s.mx.jump(p.u * 100);
        s.my.jump(p.v * 100);
        s.glow.velocity = 12;
      }
    }
    run();
  }

  let listening = false;
  function listen(on: boolean): void {
    if (on === listening) return;
    listening = on;
    const handlers: [string, (e: PointerEvent) => void][] = [
      ['pointermove', onMove],
      ['pointerenter', onMove],
      ['pointerleave', onLeave],
      ['pointerdown', onDown],
      ['pointerup', release],
      ['pointercancel', release],
    ];
    for (const [type, fn] of handlers) {
      if (on) element.addEventListener(type, fn as EventListener);
      else element.removeEventListener(type, fn as EventListener);
    }
  }

  // ---------- Enter / exit / morph ----------

  function animateTo(targets: [Spring, number][], from?: [Spring, number][]): Promise<void> {
    pending?.resolve();
    element.setAttribute(MOTION_ATTR, '');
    if (reduced()) {
      for (const [sp, v] of targets) sp.jump(v);
      write();
      return Promise.resolve();
    }
    for (const [sp, v] of from ?? []) sp.jump(v);
    for (const [sp, v] of targets) sp.target = v;
    return new Promise((resolve) => {
      pending = { springs: targets.map(([sp]) => sp), resolve };
      run();
    });
  }

  function finishMorph(): void {
    if (!morphing) return;
    const m = morphing;
    morphing = null;
    element.style.width = m.prevW;
    element.style.height = m.prevH;
    host.liquid()?.freeze(false);
    m.resolve();
  }

  return {
    configure(next, spring) {
      opts = next && !reduced() ? next : null;
      follow = { ...SPRINGS.follow, ...spring };
      for (const key of ['mx', 'my', 'lx', 'ly', 'rx', 'ry', 'lensX', 'lensY'] as const) s[key].config = follow;
      if (opts) element.setAttribute(MOTION_ATTR, '');
      host.liquid()?.setOverlays(!!opts && (opts.lens || opts.ripple));
      listen(!!opts);
      if (!opts) onLeave();
      write();
    },

    enter() {
      return animateTo(
        [[s.opacity, 1], [s.sx, 1], [s.sy, 1], [s.strength, 1]],
        [[s.opacity, 0], [s.sx, 0.9], [s.sy, 0.9], [s.strength, 0]],
      );
    },

    exit() {
      return animateTo([[s.opacity, 0], [s.sx, 0.92], [s.sy, 0.92], [s.strength, 0]]);
    },

    morph(change) {
      finishMorph();
      const startW = element.offsetWidth;
      const startH = element.offsetHeight;
      change();
      const endW = element.offsetWidth;
      const endH = element.offsetHeight;
      if (reduced() || (startW === endW && startH === endH)) return Promise.resolve();

      element.setAttribute(MOTION_ATTR, '');
      // With content-box sizing, CSS width excludes padding and border; offset sizes include them.
      const cs = getComputedStyle(element);
      const sum = (...props: string[]) => props.reduce((t, p) => t + (parseFloat(cs.getPropertyValue(p)) || 0), 0);
      const contentBox = cs.boxSizing !== 'border-box';
      return new Promise((resolve) => {
        morphing = {
          resolve,
          extraW: contentBox ? sum('padding-left', 'padding-right', 'border-left-width', 'border-right-width') : 0,
          extraH: contentBox ? sum('padding-top', 'padding-bottom', 'border-top-width', 'border-bottom-width') : 0,
          prevW: element.style.width,
          prevH: element.style.height,
        };
        host.liquid()?.freeze(true);
        s.w.jump(startW);
        s.h.jump(startH);
        s.w.target = endW;
        s.h.target = endH;
        write();
        run();
      });
    },

    destroy() {
      stopTicking(tick);
      listen(false);
      finishMorph();
      pending?.resolve();
      pending = null;
      for (const v of Object.values(VARS)) element.style.removeProperty(v);
      element.removeAttribute(MOTION_ATTR);
    },
  };
}
