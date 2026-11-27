import { displacementUrl, radialUrl } from './displacement.js';
import type { LiquidOptions } from './types.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const ROOT_ID = 'webglassfx-filters';
/** The rim map is smooth, so it is generated at most this many pixels wide/tall and stretched. */
const MAX_MAP_SIZE = 512;

export const LIQUID_ATTR = 'data-wgfx-liquid';
export const FILTER_PROP = '--wgfx-liquid-filter';
export const LIQUID_BLUR_PROP = '--wgfx-liquid-blur';

export const LIQUID_DEFAULTS = { refraction: 0.6, aberration: 0.25 } as const;

/** A round distortion laid over the rim map: centre (x, y) and diameter in element px, strength 0–1. */
export interface Overlay {
  x: number;
  y: number;
  size: number;
  strength: number;
}

export type OverlayKind = 'lens' | 'ripple';

export interface LiquidController {
  set(options: LiquidOptions): void;
  /** Include the lens/ripple layers in the filter (costs a few extra primitives). */
  setOverlays(on: boolean): void;
  /** Update a layer. Cheap: only attributes change, no map is regenerated. */
  setOverlay(kind: OverlayKind, overlay: Overlay | null): void;
  /** Scale the whole refraction, 0–1 (used by enter/exit). */
  setStrength(k: number): void;
  /** While frozen, resizes stretch the current map instead of regenerating it (used by morph). */
  freeze(on: boolean): void;
  destroy(): void;
}

let counter = 0;
const INSTANCE_TAG = Math.random().toString(36).slice(2, 7);

/**
 * Max push of each layer as a fraction of its radius, × 2 (feDisplacementMap
 * moves by scale × (value − 0.5)). Lens: ≤ 10% of the radius → about 1.6×
 * magnification at the centre. Ripple: its wave is steep, so ≤ 7%.
 */
const OVERLAY_LIMIT: Record<OverlayKind, number> = { lens: 0.2, ripple: 0.14 };

function svgRoot(doc: Document): SVGSVGElement {
  let root = doc.getElementById(ROOT_ID) as SVGSVGElement | null;
  if (!root) {
    root = doc.createElementNS(SVG_NS, 'svg');
    root.id = ROOT_ID;
    root.setAttribute('aria-hidden', 'true');
    root.setAttribute('width', '0');
    root.setAttribute('height', '0');
    // Not display:none: some engines skip filters defined inside hidden SVG.
    root.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none';
    doc.body.appendChild(root);
  }
  return root;
}

function node(doc: Document, name: string, attrs: Record<string, string | number> = {}, children: Element[] = []): SVGElement {
  const n = doc.createElementNS(SVG_NS, name);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  n.append(...children);
  return n;
}

/** Corner radius in px from computed style, clamped to what fits. */
function cornerRadius(element: HTMLElement, w: number, h: number): number {
  const raw = getComputedStyle(element).borderTopLeftRadius.split(' ')[0] ?? '0';
  const value = parseFloat(raw) || 0;
  const px = raw.endsWith('%') ? (value / 100) * Math.min(w, h) : value;
  return Math.min(px, w / 2, h / 2);
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

interface OverlayNodes {
  image: SVGElement;
  funcs: SVGElement[];
}

/**
 * Refraction for one element: an SVG <filter> that displaces the backdrop
 * through a lens-shaped rim map, optionally split per RGB channel for
 * chromatic aberration, plus optional animated lens/ripple layers.
 * The filter reaches the element through the --wgfx-liquid-filter property.
 */
export function createLiquid(element: HTMLElement): LiquidController {
  const doc = element.ownerDocument;
  // Random prefix: two copies of the library on one page must not share ids.
  const id = `wgfx-liquid-${INSTANCE_TAG}-${++counter}`;
  const filter = node(doc, 'filter', {
    id,
    x: 0,
    y: 0,
    filterUnits: 'userSpaceOnUse',
    primitiveUnits: 'userSpaceOnUse',
    'color-interpolation-filters': 'sRGB',
  });
  svgRoot(doc).appendChild(filter);

  let options: LiquidOptions = {};
  let overlaysOn = false;
  let frozen = false;
  let strength = 1;
  let frame = 0;
  let lastKey = '';
  let rimImage: SVGElement | null = null;
  let displacers: { el: SVGElement; base: number }[] = [];
  let baseScale = 0;
  const overlayNodes = new Map<OverlayKind, OverlayNodes>();
  const overlayState = new Map<OverlayKind, Overlay | null>();

  function applyStrength(): void {
    for (const d of displacers) d.el.setAttribute('scale', String(d.base * strength));
  }

  function applyOverlay(kind: OverlayKind): void {
    const nodes = overlayNodes.get(kind);
    if (!nodes) return;
    const o = overlayState.get(kind);
    // Cap the push relative to the layer's radius so the image is magnified or
    // rippled but never folds over itself (which reads as a swirl, not glass).
    const limit = o && baseScale > 0 ? (OVERLAY_LIMIT[kind] * (o.size / 2)) / baseScale : 0;
    const s = o ? clamp01(o.strength) * Math.min(1, limit) : 0;
    if (o) {
      nodes.image.setAttribute('x', String(o.x - o.size / 2));
      nodes.image.setAttribute('y', String(o.y - o.size / 2));
      nodes.image.setAttribute('width', String(Math.max(1, o.size)));
      nodes.image.setAttribute('height', String(Math.max(1, o.size)));
    }
    // Lerp the layer towards neutral grey: slope s keeps s of the push.
    for (const f of nodes.funcs) {
      f.setAttribute('slope', String(s));
      f.setAttribute('intercept', String(0.5 - 0.5 * s));
    }
  }

  function render(): void {
    frame = 0;
    const w = element.offsetWidth;
    const h = element.offsetHeight;
    if (!w || !h) return;

    filter.setAttribute('width', String(w));
    filter.setAttribute('height', String(h));
    if (frozen && rimImage) {
      // Stretch the existing map; it is regenerated when unfrozen.
      rimImage.setAttribute('width', String(w));
      rimImage.setAttribute('height', String(h));
      return;
    }

    const radius = cornerRadius(element, w, h);
    const bezel = options.bezel ?? Math.min(48, Math.max(12, Math.min(w, h) * 0.18));
    const refraction = clamp01(options.refraction ?? LIQUID_DEFAULTS.refraction);
    const aberration = clamp01(options.aberration ?? LIQUID_DEFAULTS.aberration);

    const key = [w, h, radius, bezel, refraction, aberration, overlaysOn].join();
    if (key === lastKey) return;
    lastKey = key;

    const k = Math.min(1, MAX_MAP_SIZE / Math.max(w, h));
    const url = displacementUrl({ width: w * k, height: h * k, radius: radius * k, bezel: bezel * k }, doc);
    if (!url) return;

    rimImage = node(doc, 'feImage', { href: url, x: 0, y: 0, width: w, height: h, preserveAspectRatio: 'none', result: 'rim' });
    const nodes: SVGElement[] = [rimImage];
    overlayNodes.clear();
    let map = 'rim';

    if (overlaysOn) {
      nodes.push(node(doc, 'feFlood', { 'flood-color': 'rgb(128,128,128)', result: 'neutral' }));
      for (const kind of ['lens', 'ripple'] as const) {
        const href = radialUrl(kind, doc);
        if (!href) continue;
        const image = node(doc, 'feImage', { href, x: 0, y: 0, width: 1, height: 1, preserveAspectRatio: 'none', result: `${kind}Raw` });
        const funcs = [node(doc, 'feFuncR', { type: 'linear' }), node(doc, 'feFuncG', { type: 'linear' })];
        nodes.push(
          image,
          node(doc, 'feComponentTransfer', { in: `${kind}Raw`, result: `${kind}Scaled` }, funcs),
          node(doc, 'feMerge', { result: `${kind}Full` }, [
            node(doc, 'feMergeNode', { in: 'neutral' }),
            node(doc, 'feMergeNode', { in: `${kind}Scaled` }),
          ]),
          // Displacements add: a + b − 0.5 keeps grey as "no movement".
          node(doc, 'feComposite', { in: map, in2: `${kind}Full`, operator: 'arithmetic', k1: 0, k2: 1, k3: 1, k4: -0.5, result: `${kind}Map` }),
        );
        map = `${kind}Map`;
        overlayNodes.set(kind, { image, funcs });
      }
    }

    // Max shift = scale / 2 at the very edge, so scale = 3 × bezel × refraction
    // moves edge pixels up to 1.5 bezels inwards at full strength.
    const scale = 3 * bezel * refraction;
    baseScale = scale;
    displacers = [];
    const displace = (mult: number, result: string) => {
      const el = node(doc, 'feDisplacementMap', { in: 'SourceGraphic', in2: map, xChannelSelector: 'R', yChannelSelector: 'G', result });
      displacers.push({ el, base: scale * mult });
      return el;
    };

    if (aberration === 0) {
      nodes.push(displace(1, 'out'));
    } else {
      // Each colour channel bends by a slightly different amount, like a real prism.
      const spread = 0.5 * aberration;
      const only = (row: number) => {
        const m = Array(20).fill(0);
        m[row * 5 + row] = 1;
        m[18] = 1; // keep alpha
        return m.join(' ');
      };
      nodes.push(
        displace(1 + spread, 'dr'),
        node(doc, 'feColorMatrix', { in: 'dr', type: 'matrix', values: only(0), result: 'r' }),
        displace(1, 'dg'),
        node(doc, 'feColorMatrix', { in: 'dg', type: 'matrix', values: only(1), result: 'g' }),
        displace(1 - spread, 'db'),
        node(doc, 'feColorMatrix', { in: 'db', type: 'matrix', values: only(2), result: 'b' }),
        node(doc, 'feBlend', { in: 'r', in2: 'g', mode: 'screen', result: 'rg' }),
        node(doc, 'feBlend', { in: 'rg', in2: 'b', mode: 'screen', result: 'out' }),
      );
    }
    filter.replaceChildren(...nodes);
    applyStrength();
    for (const kind of overlayNodes.keys()) applyOverlay(kind);
  }

  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(render);
  };

  const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null;
  observer?.observe(element);

  element.setAttribute(LIQUID_ATTR, '');
  element.style.setProperty(FILTER_PROP, `url(#${id})`);

  return {
    set(next) {
      options = next;
      lastKey = ''; // radius or other CSS may have changed with the options
      schedule();
    },
    setOverlays(on) {
      if (on === overlaysOn) return;
      overlaysOn = on;
      schedule();
    },
    setOverlay(kind, overlay) {
      overlayState.set(kind, overlay);
      applyOverlay(kind);
    },
    setStrength(k) {
      strength = Math.max(0, k);
      applyStrength();
    },
    freeze(on) {
      if (on === frozen) return;
      frozen = on;
      if (!on) {
        lastKey = '';
        schedule();
      }
    },
    destroy() {
      if (frame) cancelAnimationFrame(frame);
      observer?.disconnect();
      filter.remove();
      const root = doc.getElementById(ROOT_ID);
      if (root && !root.hasChildNodes()) root.remove();
      element.removeAttribute(LIQUID_ATTR);
      element.style.removeProperty(FILTER_PROP);
      element.style.removeProperty(LIQUID_BLUR_PROP);
    },
  };
}
