import { BASE_CLASS, isPreset, presetClass, PRESETS } from './presets.js';
import { createLiquid, LIQUID_BLUR_PROP, type LiquidController } from './liquid.js';
import { createMotion, resolveAnimate, type Motion } from './motion.js';
import { injectStyles } from './styles.js';
import { support } from './support.js';
import type { GlassInstance, GlassOptions, Length, LiquidOptions } from './types.js';

export interface GlassConfig {
  /** Inject the stylesheet automatically on first use. Default true. */
  injectStyles: boolean;
}

const config: GlassConfig = { injectStyles: true };

/** Change global behaviour, e.g. `configure({ injectStyles: false })` when you ship the CSS yourself. */
export function configure(next: Partial<GlassConfig>): void {
  Object.assign(config, next);
}

const px = (v: Length): string => (typeof v === 'number' ? `${v}px` : v);

type StyleKey = Exclude<keyof GlassOptions, 'preset' | 'liquid' | 'animate'>;

/** Each option and the CSS custom property it controls. */
const PROPERTIES: { [K in StyleKey]-?: [string, (v: NonNullable<GlassOptions[K]>) => string] } = {
  blur: ['--wgfx-blur', px],
  saturate: ['--wgfx-saturate', (v) => (typeof v === 'number' ? `${v}%` : v)],
  tint: ['--wgfx-tint', String],
  fallback: ['--wgfx-fallback', String],
  border: ['--wgfx-border', String],
  borderWidth: ['--wgfx-border-width', px],
  highlight: ['--wgfx-highlight', String],
  lightAngle: ['--wgfx-light-angle', (v) => `${v}deg`],
  radius: ['--wgfx-radius', px],
  shadow: ['--wgfx-shadow', String],
  noise: ['--wgfx-noise', (v) => String(Math.min(1, Math.max(0, v)))],
};

const STYLE_KEYS = Object.keys(PROPERTIES) as StyleKey[];

export type GlassTarget = HTMLElement | string;

function resolve(target: GlassTarget): HTMLElement {
  const el = typeof target === 'string' ? document.querySelector<HTMLElement>(target) : target;
  if (!el) throw new Error(`[webglassfx] No element matches "${String(target)}".`);
  return el;
}

/**
 * Turn an element into glass.
 *
 * @example
 * const panel = glass('#card', { preset: 'frosted', blur: 24 });
 * panel.update({ tint: 'rgb(255 255 255 / .3)' });
 * panel.destroy();
 */
export function glass(target: GlassTarget, options: GlassOptions = {}): GlassInstance {
  const element = resolve(target);
  if (config.injectStyles) injectStyles(element.ownerDocument);

  const hadBaseClass = element.classList.contains(BASE_CLASS);
  const applied = new Set<string>();
  let current: GlassOptions = {};
  let destroyed = false;
  let liquid: LiquidController | null = null;
  let motion: Motion | null = null;
  let autoEntered = false;

  /** Created on first need, so plain glass elements carry no animation state. */
  function getMotion(): Motion {
    motion ??= createMotion({
      element,
      liquid: () => liquid,
      lightAngle: () => current.lightAngle ?? 135,
    });
    return motion;
  }

  function syncMotion(): void {
    const resolved = resolveAnimate(current.animate);
    if (!resolved && !motion) return;
    const opts = typeof current.animate === 'object' ? current.animate : {};
    getMotion().configure(resolved, opts.spring);
    if (opts.enter && !autoEntered) {
      autoEntered = true;
      void getMotion().enter();
    }
  }

  /** Liquid runs only where it renders; otherwise the element simply stays frosted. */
  function syncLiquid(): void {
    const wanted = current.liquid ?? current.preset === 'liquid';
    const canRender = support.backdropSvgFilter() && !support.prefersReducedTransparency();
    if (!wanted || !canRender) {
      liquid?.destroy();
      liquid = null;
      return;
    }
    const opts: LiquidOptions = typeof current.liquid === 'object' ? current.liquid : {};
    liquid ??= createLiquid(element);
    if (opts.blur === undefined) element.style.removeProperty(LIQUID_BLUR_PROP);
    else element.style.setProperty(LIQUID_BLUR_PROP, px(opts.blur));
    liquid.set(opts);
  }

  function apply(next: GlassOptions): void {
    if (next.preset !== undefined && !isPreset(next.preset)) {
      console.warn(`[webglassfx] Unknown preset "${String(next.preset)}". Use one of: ${PRESETS.join(', ')}.`);
      next = { ...next, preset: undefined };
    }
    current = { ...current, ...next };

    element.classList.add(BASE_CLASS);
    for (const p of PRESETS) element.classList.toggle(presetClass(p), p === current.preset);

    for (const key of STYLE_KEYS) {
      const [prop, format] = PROPERTIES[key];
      const value = current[key];
      if (value === undefined || value === null) {
        if (applied.delete(prop)) element.style.removeProperty(prop);
      } else {
        element.style.setProperty(prop, (format as (v: unknown) => string)(value));
        applied.add(prop);
      }
    }
    syncLiquid();
    syncMotion();
  }

  apply(options);

  return {
    element,
    get liquid() {
      return liquid !== null;
    },
    enter() {
      return destroyed ? Promise.resolve() : getMotion().enter();
    },
    exit() {
      return destroyed ? Promise.resolve() : getMotion().exit();
    },
    morph(change) {
      if (destroyed) {
        change();
        return Promise.resolve();
      }
      return getMotion().morph(change);
    },
    update(next) {
      if (destroyed) throw new Error('[webglassfx] This instance was destroyed.');
      apply(next);
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      motion?.destroy();
      motion = null;
      liquid?.destroy();
      liquid = null;
      for (const prop of applied) element.style.removeProperty(prop);
      for (const p of PRESETS) element.classList.remove(presetClass(p));
      if (!hadBaseClass) element.classList.remove(BASE_CLASS);
    },
  };
}

/** Apply glass to every element matching a selector (or in a list). */
export function glassAll(targets: string | ArrayLike<HTMLElement>, options: GlassOptions = {}): GlassInstance[] {
  const list = typeof targets === 'string' ? document.querySelectorAll<HTMLElement>(targets) : targets;
  return Array.from(list, (el) => glass(el, options));
}
