import {
  glass,
  glassBubbles,
  glassExpand,
  glassSelect,
  type BubblesInstance,
  type BubblesOptions,
  type GlassExpandInstance,
  type AnimateOptions,
  type GlassInstance,
  type GlassOptions,
  type GlassSelectInstance,
  type GlassSelectOptions,
  type LiquidOptions,
} from 'webglassfx';

/**
 * <wgfx-glass>: a custom element that turns itself into glass.
 * Works in plain HTML and in any framework, with attributes as options:
 *
 *   <wgfx-glass preset="liquid" animate refraction="0.8">…</wgfx-glass>
 */
export interface WgfxGlassElement extends HTMLElement {
  /** Options set from JS; merged over the attributes. */
  options: GlassOptions;
  /** The underlying instance while the element is connected. */
  readonly glass: GlassInstance | null;
  /** True while liquid refraction is rendering. */
  readonly liquid: boolean;
  enter(): Promise<void>;
  exit(): Promise<void>;
  morph(change: () => void): Promise<void>;
}

declare global {
  interface HTMLElementTagNameMap {
    'wgfx-glass': WgfxGlassElement;
  }
}

/** Plain attributes: name → option key and how to read the value. */
const NUMERIC_OR_LENGTH = (v: string): number | string => (/^-?\d*\.?\d+$/.test(v.trim()) ? Number(v) : v);
const NUMBER = (v: string): number => Number(v);
const TEXT = (v: string): string => v;

const SIMPLE: Record<string, [keyof GlassOptions, (v: string) => unknown]> = {
  preset: ['preset', TEXT],
  blur: ['blur', NUMERIC_OR_LENGTH],
  saturate: ['saturate', NUMERIC_OR_LENGTH],
  tint: ['tint', TEXT],
  fallback: ['fallback', TEXT],
  border: ['border', TEXT],
  'border-width': ['borderWidth', NUMERIC_OR_LENGTH],
  highlight: ['highlight', TEXT],
  'light-angle': ['lightAngle', NUMBER],
  radius: ['radius', NUMERIC_OR_LENGTH],
  shadow: ['shadow', TEXT],
  noise: ['noise', NUMBER],
};

const LIQUID_ATTRS = { refraction: 'refraction', aberration: 'aberration', bezel: 'bezel', 'liquid-blur': 'blur' } as const;
const ANIMATE_TOKENS = ['highlight', 'tilt', 'press', 'lens', 'ripple', 'enter'] as const;

export const OBSERVED_ATTRIBUTES = [
  ...Object.keys(SIMPLE),
  'liquid',
  ...Object.keys(LIQUID_ATTRS),
  'animate',
  'tilt',
  'press',
];

const isOff = (v: string | null) => v === 'false' || v === 'off';

/**
 * Reads glass options from an element's attributes. Every option key is
 * present (undefined when its attribute is missing) so that removing an
 * attribute resets the option on update().
 */
export function optionsFromAttributes(el: Element): GlassOptions {
  const out: Record<string, unknown> = {};
  for (const [attr, [key, parse]] of Object.entries(SIMPLE)) {
    const v = el.getAttribute(attr);
    out[key] = v === null || v === '' ? undefined : parse(v);
  }

  // liquid: bare attribute = on; liquid="false" = off; tuning attributes imply on.
  const liquidAttr = el.getAttribute('liquid');
  const liquid: LiquidOptions = {};
  let tuned = false;
  for (const [attr, key] of Object.entries(LIQUID_ATTRS)) {
    const v = el.getAttribute(attr);
    if (v !== null && v !== '') {
      (liquid as Record<string, unknown>)[key] = key === 'blur' ? NUMERIC_OR_LENGTH(v) : Number(v);
      tuned = true;
    }
  }
  out.liquid = isOff(liquidAttr) ? false : tuned ? liquid : liquidAttr !== null ? true : undefined;

  // animate: bare = everything; "false" = off; a list ("tilt press") = those effects.
  // tilt="8" / press="0.04" set amounts and turn the effect on.
  const animateAttr = el.getAttribute('animate');
  const tilt = el.getAttribute('tilt');
  const press = el.getAttribute('press');
  if (isOff(animateAttr)) {
    out.animate = false;
  } else if (animateAttr === null && tilt === null && press === null) {
    out.animate = undefined;
  } else if ((animateAttr === '' || animateAttr === 'true') && tilt === null && press === null) {
    out.animate = true;
  } else {
    const tokens = new Set((animateAttr ?? '').split(/[\s,]+/).filter(Boolean));
    const all = animateAttr === '' || animateAttr === 'true';
    const a: AnimateOptions = {};
    for (const t of ANIMATE_TOKENS) if (all || tokens.has(t)) (a as Record<string, unknown>)[t] = true;
    if (tilt !== null) a.tilt = tilt === '' ? true : Number(tilt);
    if (press !== null) a.press = press === '' ? true : Number(press);
    out.animate = a;
  }
  return out as GlassOptions;
}

/**
 * Registers <wgfx-glass> (or your own tag name). Safe to call more than once
 * and on the server, where it does nothing.
 */
export function defineGlassElement(tag = 'wgfx-glass'): void {
  if (typeof customElements === 'undefined' || customElements.get(tag)) return;

  class GlassElement extends HTMLElement implements WgfxGlassElement {
    static observedAttributes = OBSERVED_ATTRIBUTES;
    private instance: GlassInstance | null = null;
    private extra: GlassOptions = {};

    get options(): GlassOptions {
      return { ...optionsFromAttributes(this), ...this.extra };
    }

    set options(value: GlassOptions) {
      // Keys dropped from the previous value reset to their attribute (or default).
      const cleared = Object.fromEntries(Object.keys(this.extra).map((k) => [k, undefined]));
      this.extra = { ...value };
      this.instance?.update({ ...cleared, ...this.options });
    }

    get glass(): GlassInstance | null {
      return this.instance;
    }

    get liquid(): boolean {
      return this.instance?.liquid ?? false;
    }

    connectedCallback(): void {
      this.instance ??= glass(this, this.options);
    }

    disconnectedCallback(): void {
      this.instance?.destroy();
      this.instance = null;
    }

    attributeChangedCallback(): void {
      this.instance?.update(this.options);
    }

    enter(): Promise<void> {
      return this.instance?.enter() ?? Promise.resolve();
    }

    exit(): Promise<void> {
      return this.instance?.exit() ?? Promise.resolve();
    }

    morph(change: () => void): Promise<void> {
      if (this.instance) return this.instance.morph(change);
      change();
      return Promise.resolve();
    }
  }

  customElements.define(tag, GlassElement);
}

/** Importing `webglassfx/element` registers <wgfx-glass> right away. */
defineGlassElement();

// ---------- <wgfx-select> ----------

export interface WgfxSelectElement extends HTMLElement {
  readonly instance: GlassSelectInstance | null;
}

declare global {
  interface HTMLElementTagNameMap {
    'wgfx-select': WgfxSelectElement;
  }
}

/**
 * Registers <wgfx-select>, which upgrades the <select> inside it:
 *
 *   <wgfx-select preset="liquid"><select name="size">…</select></wgfx-select>
 *
 * `preset` styles both the button and the panel; `popup-preset` / `button-preset`
 * set them separately.
 */
export function defineSelectElement(tag = 'wgfx-select'): void {
  if (typeof customElements === 'undefined' || customElements.get(tag)) return;

  class SelectElement extends HTMLElement implements WgfxSelectElement {
    static observedAttributes = ['preset', 'popup-preset', 'button-preset'];
    instance: GlassSelectInstance | null = null;

    private build(): void {
      this.instance?.destroy();
      this.instance = null;
      const select = this.querySelector('select');
      if (!select) return;
      const preset = (this.getAttribute('preset') || undefined) as GlassOptions['preset'];
      const pick = (attr: string) => ((this.getAttribute(attr) || preset) as GlassOptions['preset']) ?? undefined;
      const opts: GlassSelectOptions = {};
      if (pick('popup-preset')) opts.popup = { preset: pick('popup-preset') };
      if (pick('button-preset')) opts.button = { preset: pick('button-preset') };
      this.instance = glassSelect(select, opts);
    }

    connectedCallback(): void {
      // Children may not be parsed yet when the element is upgraded during parsing.
      if (this.querySelector('select')) this.build();
      else queueMicrotask(() => this.isConnected && !this.instance && this.build());
    }

    disconnectedCallback(): void {
      this.instance?.destroy();
      this.instance = null;
    }

    attributeChangedCallback(): void {
      if (this.instance) this.build();
    }
  }

  customElements.define(tag, SelectElement);
}

defineSelectElement();

// ---------- <wgfx-expand> ----------

export interface WgfxExpandElement extends HTMLElement {
  readonly instance: GlassExpandInstance | null;
  readonly isOpen: boolean;
  open(): Promise<void>;
  close(): Promise<void>;
  toggle(): Promise<void>;
}

declare global {
  interface HTMLElementTagNameMap {
    'wgfx-expand': WgfxExpandElement;
  }
}

/**
 * Registers <wgfx-expand>: a glass card that expands into a panel when touched.
 * The card takes the same attributes as <wgfx-glass>; the child with
 * slot="content" is what the panel shows.
 *
 *   <wgfx-expand preset="frosted" animate="highlight press" panel-preset="liquid">
 *     <h3>Wi-Fi</h3>
 *     <div slot="content">…anything, including other glass components…</div>
 *   </wgfx-expand>
 *
 * `panel-preset` styles the panel (default dark), `expand-tilt` sets the tilt
 * in degrees, `no-close-button` hides the ×. Fires `wgfx-open` / `wgfx-close`.
 */
export function defineExpandElement(tag = 'wgfx-expand'): void {
  if (typeof customElements === 'undefined' || customElements.get(tag)) return;

  class ExpandElement extends HTMLElement implements WgfxExpandElement {
    static observedAttributes = [...OBSERVED_ATTRIBUTES, 'panel-preset', 'expand-tilt'];
    instance: GlassExpandInstance | null = null;
    private card: GlassInstance | null = null;

    get isOpen(): boolean {
      return this.instance?.isOpen ?? false;
    }

    private build(): void {
      const content = this.querySelector<HTMLElement>(':scope > [slot="content"]');
      this.card = glass(this, optionsFromAttributes(this));
      if (!content) return;
      const tilt = this.getAttribute('expand-tilt');
      this.instance = glassExpand(this, {
        content,
        glass: { preset: (this.getAttribute('panel-preset') || 'dark') as GlassOptions['preset'] },
        tilt: tilt === null ? undefined : Number(tilt),
        closeButton: !this.hasAttribute('no-close-button'),
      });
    }

    private teardown(): void {
      // The content goes back inside this element, so it can be rebuilt.
      this.instance?.destroy();
      this.instance = null;
      this.card?.destroy();
      this.card = null;
    }

    connectedCallback(): void {
      if (this.querySelector(':scope > [slot="content"]')) this.build();
      else queueMicrotask(() => this.isConnected && !this.card && this.build());
    }

    disconnectedCallback(): void {
      this.teardown();
    }

    attributeChangedCallback(name: string): void {
      if (!this.card) return;
      if (name === 'panel-preset' || name === 'expand-tilt') {
        this.teardown();
        this.build();
      } else {
        this.card.update(optionsFromAttributes(this));
      }
    }

    open(): Promise<void> {
      return this.instance?.open() ?? Promise.resolve();
    }

    close(): Promise<void> {
      return this.instance?.close() ?? Promise.resolve();
    }

    toggle(): Promise<void> {
      return this.instance?.toggle() ?? Promise.resolve();
    }
  }

  customElements.define(tag, ExpandElement);
}

defineExpandElement();

// ---------- <wgfx-bubbles> ----------

export interface WgfxBubblesElement extends HTMLElement {
  readonly instance: BubblesInstance | null;
}

declare global {
  interface HTMLElementTagNameMap {
    'wgfx-bubbles': WgfxBubblesElement;
  }
}

/** Reads bubble options from attributes (palette, colors, background, count, speed, parallax, size, seed). */
export function bubblesFromAttributes(el: Element): BubblesOptions {
  const num = (name: string) => {
    const v = el.getAttribute(name);
    return v === null || v === '' ? undefined : Number(v);
  };
  const list = (name: string) =>
    (el.getAttribute(name) ?? '')
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean);
  const colors = list('colors');
  const background = list('background');
  const named = (el.getAttribute('palette') || undefined) as BubblesOptions['palette'];
  const palette: BubblesOptions['palette'] =
    colors.length || background.length
      ? {
          colors: colors.length ? colors : ['#2fd3ff', '#a55cff', '#ff6fb5'],
          background: [background[0] ?? '#0a1838', background[1] ?? background[0] ?? '#2b0f4c'],
          light: el.hasAttribute('light'),
        }
      : named;
  return { palette, count: num('count'), speed: num('speed'), parallax: num('parallax'), size: num('size'), seed: num('seed') };
}

/**
 * Registers <wgfx-bubbles>: an animated bokeh background behind its content.
 *
 *   <wgfx-bubbles palette="ios7" count="30">…</wgfx-bubbles>
 *   <wgfx-bubbles colors="#ff6fb5,#2fd3ff" background="#0a1838,#2b0f4c">…</wgfx-bubbles>
 */
export function defineBubblesElement(tag = 'wgfx-bubbles'): void {
  if (typeof customElements === 'undefined' || customElements.get(tag)) return;

  class BubblesElement extends HTMLElement implements WgfxBubblesElement {
    static observedAttributes = ['palette', 'colors', 'background', 'light', 'count', 'speed', 'parallax', 'size', 'seed'];
    instance: BubblesInstance | null = null;

    connectedCallback(): void {
      this.instance ??= glassBubbles(this, bubblesFromAttributes(this));
    }

    disconnectedCallback(): void {
      this.instance?.destroy();
      this.instance = null;
    }

    attributeChangedCallback(): void {
      this.instance?.update(bubblesFromAttributes(this));
    }
  }

  customElements.define(tag, BubblesElement);
}

defineBubblesElement();
