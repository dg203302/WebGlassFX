export type GlassPreset = 'light' | 'dark' | 'frosted' | 'clear' | 'liquid';

/** Liquid-glass refraction. Rendered in Chromium; elsewhere the panel stays frosted. */
export interface LiquidOptions {
  /** How strongly the rim bends the backdrop, 0–1. Default 0.6. */
  refraction?: number;
  /** Width of the refracting rim in px. Default: 18% of the shorter side, 12–48px. */
  bezel?: number;
  /** Colour fringing at the rim (chromatic aberration), 0–1. Default 0.25. */
  aberration?: number;
  /** Blur applied under the refraction. Default 1 (px). Frosted fallback still uses `blur`. */
  blur?: Length;
}

/** A length: numbers are pixels, strings are passed through (e.g. "1rem"). */
export type Length = number | string;

export interface GlassOptions {
  /** Built-in look to start from. Explicit options below override it. */
  preset?: GlassPreset;
  /** Backdrop blur radius. Default 16 (px). */
  blur?: Length;
  /** Backdrop saturation. Numbers are percent (160 → 160%). Default 160. */
  saturate?: number | string;
  /** Fill colour laid over the blurred backdrop. */
  tint?: string;
  /** Solid colour used when backdrop-filter is unsupported or transparency is reduced. */
  fallback?: string;
  /** Rim colour. */
  border?: string;
  /** Rim width. Default 1 (px). */
  borderWidth?: Length;
  /** Colour of the lit edge and inner top highlight. */
  highlight?: string;
  /** Direction the light comes from, in degrees. Default 135. */
  lightAngle?: number;
  /** Corner radius. Default 20 (px). */
  radius?: Length;
  /** Any CSS box-shadow for the drop shadow. */
  shadow?: string;
  /** Grain amount, 0–1. Default 0. */
  noise?: number;
  /**
   * Liquid-glass refraction: `true` for defaults or an options object.
   * On by default with the `liquid` preset; pass `false` to turn it off.
   */
  liquid?: boolean | LiquidOptions;
  /**
   * Interactive animations. `true` turns on everything that applies;
   * an object picks effects. Disabled when the user prefers reduced motion.
   */
  animate?: boolean | AnimateOptions;
}

/** Physics for the pointer-following animations. */
export interface SpringOptions {
  /** Pull towards the target. Default 220. */
  stiffness?: number;
  /** Friction; lower overshoots more. Default 26. */
  damping?: number;
  /** Default 1. */
  mass?: number;
}

export interface AnimateOptions {
  /** A soft light that follows the pointer, and the rim light turns towards it. All browsers. */
  highlight?: boolean;
  /** 3D tilt towards the pointer: `true` (6°) or the max angle in degrees. All browsers. */
  tilt?: boolean | number;
  /** Jelly squish on press: `true` (0.06) or the amount. All browsers. */
  press?: boolean | number;
  /** A magnifying lens that follows the pointer. Liquid only. */
  lens?: boolean;
  /** A refraction wave from the touch point on press. Liquid; elsewhere a flash of light. */
  ripple?: boolean;
  /** Play `enter()` as soon as the element becomes glass. */
  enter?: boolean;
  /** Tune how the pointer-following effects move. */
  spring?: SpringOptions;
}

export interface GlassInstance {
  readonly element: HTMLElement;
  /** Merge new options into the current ones and re-apply. Pass `undefined` to reset one. */
  update(options: GlassOptions): void;
  /** Remove every class and property WebGlassFX added. */
  destroy(): void;
  /** True while liquid refraction is actually rendering (false when it fell back to frosted). */
  readonly liquid: boolean;
  /** Animate in: fade, grow and (liquid) let the refraction materialise. */
  enter(): Promise<void>;
  /** Animate out. The element stays in the DOM; remove it when the promise resolves. */
  exit(): Promise<void>;
  /**
   * Morph to a new size: make your layout change inside `change`, and the
   * element springs from its old size to the new one.
   */
  morph(change: () => void): Promise<void>;
}
