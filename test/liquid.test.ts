import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { glass, support } from '../src';
import { displacementData, NEUTRAL } from '../src/core/displacement';

describe('displacementData()', () => {
  const W = 100;
  const H = 60;
  const data = displacementData({ width: W, height: H, radius: 20, bezel: 15 });
  const at = (x: number, y: number) => {
    const i = (y * W + x) * 4;
    return { r: data[i], g: data[i + 1], b: data[i + 2], a: data[i + 3] };
  };

  it('has one RGBA pixel per map pixel', () => {
    expect(data).toHaveLength(W * H * 4);
  });

  it('leaves the flat centre neutral', () => {
    expect(at(50, 30)).toEqual({ r: NEUTRAL, g: NEUTRAL, b: NEUTRAL, a: 255 });
  });

  it('points inwards along the rim, strongest at the edge', () => {
    // left edge → sample to the right (r > 128); right edge → to the left
    expect(at(0, 30).r).toBeGreaterThan(NEUTRAL + 100);
    expect(at(W - 1, 30).r).toBeLessThan(NEUTRAL - 100);
    // top edge → sample downwards (g > 128); bottom edge → upwards
    expect(at(50, 0).g).toBeGreaterThan(NEUTRAL + 100);
    expect(at(50, H - 1).g).toBeLessThan(NEUTRAL - 100);
    // weaker further in
    expect(at(8, 30).r).toBeLessThan(at(1, 30).r);
    expect(at(8, 30).r).toBeGreaterThan(NEUTRAL);
  });

  it('is neutral outside the rounded corner', () => {
    expect(at(0, 0)).toEqual({ r: NEUTRAL, g: NEUTRAL, b: NEUTRAL, a: 255 });
  });

  it('points diagonally inside a corner', () => {
    const p = at(8, 8);
    expect(p.r).toBeGreaterThan(NEUTRAL);
    expect(p.g).toBeGreaterThan(NEUTRAL);
  });

  it('is mirror-symmetric', () => {
    for (const [x, y] of [[3, 30], [12, 5], [40, 2]]) {
      const a = at(x, y);
      const b = at(W - 1 - x, y);
      expect(a.r - NEUTRAL).toBeCloseTo(-(b.r - NEUTRAL), -0.5);
      expect(a.g).toBe(b.g);
    }
  });
});

describe('liquid glass', () => {
  let el: HTMLElement;
  const filters = () => document.querySelectorAll('#webglassfx-filters filter');

  beforeEach(() => {
    document.head.innerHTML = '';
    document.body.innerHTML = '<div id="card"></div>';
    el = document.getElementById('card')!;
  });

  afterEach(() => vi.restoreAllMocks());

  const supported = (yes = true) => vi.spyOn(support, 'backdropSvgFilter').mockReturnValue(yes);

  it('wires an SVG filter into the element where refraction is supported', () => {
    supported();
    const g = glass(el, { preset: 'liquid' });
    expect(g.liquid).toBe(true);
    expect(el.hasAttribute('data-wgfx-liquid')).toBe(true);
    expect(filters()).toHaveLength(1);
    expect(el.style.getPropertyValue('--wgfx-liquid-filter')).toBe(`url(#${filters()[0].id})`);
  });

  it('stays frosted where refraction is not supported', () => {
    supported(false);
    const g = glass(el, { preset: 'liquid' });
    expect(g.liquid).toBe(false);
    expect(el.classList.contains('wgfx--liquid')).toBe(true);
    expect(el.hasAttribute('data-wgfx-liquid')).toBe(false);
    expect(filters()).toHaveLength(0);
  });

  it('stays frosted when the user prefers reduced transparency', () => {
    supported();
    vi.spyOn(support, 'prefersReducedTransparency').mockReturnValue(true);
    expect(glass(el, { liquid: true }).liquid).toBe(false);
  });

  it('works with any preset via the liquid option, and can be turned off', () => {
    supported();
    const g = glass(el, { preset: 'dark', liquid: { refraction: 0.3, blur: 2 } });
    expect(g.liquid).toBe(true);
    expect(el.style.getPropertyValue('--wgfx-liquid-blur')).toBe('2px');

    g.update({ liquid: false });
    expect(g.liquid).toBe(false);
    expect(el.hasAttribute('data-wgfx-liquid')).toBe(false);
    expect(el.style.getPropertyValue('--wgfx-liquid-filter')).toBe('');
    expect(el.style.getPropertyValue('--wgfx-liquid-blur')).toBe('');
    expect(document.getElementById('webglassfx-filters')).toBeNull();
  });

  it('liquid: false overrides the liquid preset', () => {
    supported();
    expect(glass(el, { preset: 'liquid', liquid: false }).liquid).toBe(false);
  });

  it('reuses one filter across updates and removes it on destroy', () => {
    supported();
    const g = glass(el, { preset: 'liquid' });
    g.update({ liquid: { refraction: 1 } });
    g.update({ radius: 40 });
    expect(filters()).toHaveLength(1);
    g.destroy();
    expect(filters()).toHaveLength(0);
    expect(el.hasAttribute('data-wgfx-liquid')).toBe(false);
    expect(el.className).toBe('');
  });

  it('gives each element its own filter', () => {
    supported();
    document.body.innerHTML = '<div id="a"></div><div id="b"></div>';
    const a = glass('#a', { liquid: true });
    glass('#b', { liquid: true });
    expect(filters()).toHaveLength(2);
    a.destroy();
    expect(filters()).toHaveLength(1);
  });
});
