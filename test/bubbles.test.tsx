import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, describe, expect, it } from 'vitest';
import '../src/element';
import { bubblesFromAttributes } from '../src/element';
import { BUBBLE_PALETTES, createBubbles, glassBubbles } from '../src';
import { GlassBubbles } from '../src/react';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('createBubbles()', () => {
  const colors = BUBBLE_PALETTES.ios7.colors;

  it('is reproducible with a seed', () => {
    expect(createBubbles(20, colors, 42)).toEqual(createBubbles(20, colors, 42));
    expect(createBubbles(20, colors, 42)).not.toEqual(createBubbles(20, colors, 43));
  });

  it('makes the requested number of bubbles, far ones first', () => {
    const list = createBubbles(25, colors, 7);
    expect(list).toHaveLength(25);
    for (let i = 1; i < list.length; i++) expect(list[i].z).toBeGreaterThanOrEqual(list[i - 1].z);
  });

  it('keeps values in sensible ranges and uses the palette', () => {
    for (const b of createBubbles(60, colors, 3)) {
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.x).toBeLessThan(1);
      expect(b.z).toBeGreaterThanOrEqual(0);
      expect(b.z).toBeLessThanOrEqual(1);
      expect(b.r).toBeGreaterThan(0);
      expect(b.alpha).toBeGreaterThan(0);
      expect(b.alpha).toBeLessThanOrEqual(1);
      expect(colors).toContain(b.color);
    }
  });

  it('scales radii with size', () => {
    const a = createBubbles(5, colors, 1, 1);
    const b = createBubbles(5, colors, 1, 2);
    expect(b[0].r).toBeCloseTo(a[0].r * 2);
  });
});

describe('glassBubbles()', () => {
  it('adds a hidden canvas behind the content and removes it on destroy', () => {
    document.body.innerHTML = '<section id="s"><p>Hi</p></section>';
    const s = document.getElementById('s')!;
    const b = glassBubbles(s, { palette: 'ocean', seed: 5 });
    expect(s.firstElementChild).toBe(b.canvas);
    expect(b.canvas.getAttribute('aria-hidden')).toBe('true');
    expect(s.classList.contains('wgfx-bubbles')).toBe(true);
    b.destroy();
    expect(s.querySelector('canvas')).toBeNull();
    expect(s.classList.contains('wgfx-bubbles')).toBe(false);
    expect(s.textContent).toBe('Hi');
  });

  it('reports its options, including the seed it used, for exporting', () => {
    document.body.innerHTML = '<div id="s"></div>';
    const b = glassBubbles('#s', { palette: 'sunset', count: 12 });
    expect(b.options.palette).toBe('sunset');
    expect(typeof b.options.seed).toBe('number');
    const seed = b.options.seed;
    b.update({ palette: 'aurora', speed: 2 });
    expect(b.options).toMatchObject({ palette: 'aurora', speed: 2, count: 12, seed });
  });

  it('throws a clear error for a missing element', () => {
    expect(() => glassBubbles('#nope')).toThrow(/no element matches/);
  });
});

describe('<wgfx-bubbles>', () => {
  it('reads named palettes and custom colours from attributes', () => {
    const host = document.createElement('div');
    host.innerHTML = '<x palette="aurora" count="18" speed="0.5"></x>';
    expect(bubblesFromAttributes(host.firstElementChild!)).toMatchObject({ palette: 'aurora', count: 18, speed: 0.5 });
    host.innerHTML = '<x colors="#f00, #0f0" background="#000,#111" light></x>';
    expect(bubblesFromAttributes(host.firstElementChild!).palette).toEqual({ colors: ['#f00', '#0f0'], background: ['#000', '#111'], light: true });
  });

  it('paints behind its children while connected', () => {
    document.body.innerHTML = '<wgfx-bubbles palette="ios7"><h1>Home</h1></wgfx-bubbles>';
    const el = document.querySelector('wgfx-bubbles')!;
    expect(el.instance).not.toBeNull();
    expect(el.querySelector('canvas.wgfx-bubbles__canvas')).not.toBeNull();
    el.remove();
    expect(el.querySelector('canvas')).toBeNull();
  });
});

describe('<GlassBubbles>', () => {
  it('renders children over a bubble canvas', () => {
    document.body.innerHTML = '<div id="root"></div>';
    const root = createRoot(document.getElementById('root')!);
    act(() => root.render(<GlassBubbles palette="ocean" className="hero" id="b"><p>Hello</p></GlassBubbles>));
    const el = document.getElementById('b')!;
    expect(el.className).toBe('hero wgfx-bubbles');
    expect(el.querySelector('canvas')).not.toBeNull();
    expect(el.querySelector('p')!.textContent).toBe('Hello');
    act(() => root.unmount());
  });
});

describe('update()', () => {
  it('keeps the layout when only speed or parallax change', () => {
    document.body.innerHTML = '<div id="s"></div>';
    const b = glassBubbles('#s', { palette: 'ios7', seed: 9, count: 10 });
    const seed = b.options.seed;
    b.update({ palette: 'ios7', speed: 2, parallax: 0 });
    expect(b.options.seed).toBe(seed);
    expect(b.options).toMatchObject({ speed: 2, parallax: 0, count: 10 });
  });
});
