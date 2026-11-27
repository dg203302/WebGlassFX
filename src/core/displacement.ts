/**
 * Builds the displacement map that bends the backdrop like a glass lens.
 *
 * The map is an RGBA image where red = horizontal offset and green = vertical
 * offset, both centred on 128 (no movement). Inside a band of width `bezel`
 * along the rounded-rect edge, pixels point inwards, strongest at the edge,
 * so the rim pulls in content from further inside: the "thick glass edge" look.
 * The flat centre stays neutral and reads as clear glass.
 */
export interface DisplacementInput {
  width: number;
  height: number;
  /** Corner radius in the same units as width/height. */
  radius: number;
  /** Width of the refracting rim. */
  bezel: number;
}

export const NEUTRAL = 128;

export function displacementData({ width, height, radius, bezel }: DisplacementInput): Uint8ClampedArray<ArrayBuffer> {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const r = Math.min(Math.max(0, radius), w / 2, h / 2);
  const b = Math.max(0.0001, bezel);
  const data = new Uint8ClampedArray(w * h * 4);

  const hx = w / 2 - r;
  const hy = h / 2 - r;

  for (let y = 0; y < h; y++) {
    const py = y + 0.5 - h / 2;
    const qy = Math.abs(py) - hy;
    for (let x = 0; x < w; x++) {
      const px = x + 0.5 - w / 2;
      const qx = Math.abs(px) - hx;

      // Signed distance to the rounded rect (negative inside) and its outward normal.
      let dist: number;
      let nx: number;
      let ny: number;
      if (qx > 0 && qy > 0) {
        const len = Math.hypot(qx, qy);
        dist = len - r;
        nx = (qx / len) * Math.sign(px);
        ny = (qy / len) * Math.sign(py);
      } else if (qx > qy) {
        dist = qx - r;
        nx = Math.sign(px) || 1;
        ny = 0;
      } else {
        dist = qy - r;
        nx = 0;
        ny = Math.sign(py) || 1;
      }

      const depth = -dist; // distance inside the shape
      let dx = 0;
      let dy = 0;
      if (depth > 0 && depth < b) {
        const t = 1 - depth / b; // 1 at the edge, 0 where the rim ends
        const m = t * t; // ease: strong at the edge, smooth into the flat centre
        dx = -nx * m;
        dy = -ny * m;
      }

      const i = (y * w + x) * 4;
      data[i] = NEUTRAL + dx * 127;
      data[i + 1] = NEUTRAL + dy * 127;
      data[i + 2] = NEUTRAL;
      data[i + 3] = 255;
    }
  }
  return data;
}

/** Renders displacement data to a PNG data URL. Returns null where canvas is unavailable. */
export function displacementUrl(input: DisplacementInput, doc: Document): string | null {
  const w = Math.max(1, Math.round(input.width));
  const h = Math.max(1, Math.round(input.height));
  const canvas = doc.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = canvas.getContext('2d');
  } catch {
    return null;
  }
  if (!ctx || typeof ImageData === 'undefined') return null;
  ctx.putImageData(new ImageData(displacementData({ ...input, width: w, height: h }), w, h), 0, 0);
  return canvas.toDataURL('image/png');
}

/**
 * A round displacement map of `size`×`size`. `profile(t)` gives the push at
 * normalised distance t (0 = centre, 1 = edge): positive samples outwards,
 * negative samples towards the centre. Pixels outside the circle are fully
 * transparent so the map can be laid over a neutral background.
 */
export function radialData(size: number, profile: (t: number) => number): Uint8ClampedArray<ArrayBuffer> {
  const n = Math.max(2, Math.round(size));
  const data = new Uint8ClampedArray(n * n * 4);
  const c = n / 2;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const dx = x + 0.5 - c;
      const dy = y + 0.5 - c;
      const d = Math.hypot(dx, dy);
      const t = d / c;
      const i = (y * n + x) * 4;
      if (t >= 1) continue; // transparent
      const m = Math.max(-1, Math.min(1, profile(t)));
      const ux = d ? dx / d : 0;
      const uy = d ? dy / d : 0;
      data[i] = NEUTRAL + ux * m * 127;
      data[i + 1] = NEUTRAL + uy * m * 127;
      data[i + 2] = NEUTRAL;
      data[i + 3] = 255;
    }
  }
  return data;
}

/** Magnifier: samples towards the centre, strongest halfway out, fading to nothing at the rim. */
export const lensProfile = (t: number): number => -4 * t * (1 - t);

/** Ripple: a single outward wave just inside the rim. */
export const rippleProfile = (t: number): number => Math.exp(-(((t - 0.82) / 0.09) ** 2));

const RADIAL_SIZE = 256;
const radialCache = new WeakMap<Document, Map<string, string | null>>();

/** PNG data URL for a radial map, generated once per document. */
export function radialUrl(kind: 'lens' | 'ripple', doc: Document): string | null {
  let cache = radialCache.get(doc);
  if (!cache) radialCache.set(doc, (cache = new Map()));
  if (!cache.has(kind)) {
    const canvas = doc.createElement('canvas');
    canvas.width = canvas.height = RADIAL_SIZE;
    let url: string | null = null;
    try {
      const ctx = canvas.getContext('2d');
      if (ctx && typeof ImageData !== 'undefined') {
        const data = radialData(RADIAL_SIZE, kind === 'lens' ? lensProfile : rippleProfile);
        ctx.putImageData(new ImageData(data, RADIAL_SIZE, RADIAL_SIZE), 0, 0);
        url = canvas.toDataURL('image/png');
      }
    } catch {
      url = null;
    }
    cache.set(kind, url);
  }
  return cache.get(kind) ?? null;
}
