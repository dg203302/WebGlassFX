import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { configure, glass, glassAll, injectStyles, PRESETS, support } from '../src';

let el: HTMLElement;

beforeEach(() => {
  document.head.innerHTML = '';
  document.body.innerHTML = '<div id="card" class="mine" style="color: red"></div><p class="g"></p><p class="g"></p>';
  el = document.getElementById('card')!;
  configure({ injectStyles: true });
});

afterEach(() => vi.restoreAllMocks());

describe('glass()', () => {
  it('adds the base class and keeps existing classes and styles', () => {
    glass(el);
    expect(el.classList.contains('wgfx')).toBe(true);
    expect(el.classList.contains('mine')).toBe(true);
    expect(el.style.color).toBe('red');
  });

  it('accepts a selector', () => {
    expect(glass('#card').element).toBe(el);
  });

  it('throws a clear error when the selector matches nothing', () => {
    expect(() => glass('#missing')).toThrow(/No element matches "#missing"/);
  });

  it('applies the preset class', () => {
    glass(el, { preset: 'frosted' });
    expect(el.classList.contains('wgfx--frosted')).toBe(true);
  });

  it('turns options into CSS custom properties with units', () => {
    glass(el, { blur: 24, saturate: 150, radius: '1rem', lightAngle: 90, borderWidth: 2, tint: 'red' });
    expect(el.style.getPropertyValue('--wgfx-blur')).toBe('24px');
    expect(el.style.getPropertyValue('--wgfx-saturate')).toBe('150%');
    expect(el.style.getPropertyValue('--wgfx-radius')).toBe('1rem');
    expect(el.style.getPropertyValue('--wgfx-light-angle')).toBe('90deg');
    expect(el.style.getPropertyValue('--wgfx-border-width')).toBe('2px');
    expect(el.style.getPropertyValue('--wgfx-tint')).toBe('red');
  });

  it('clamps noise to 0–1', () => {
    const g = glass(el, { noise: 3 });
    expect(el.style.getPropertyValue('--wgfx-noise')).toBe('1');
    g.update({ noise: -1 });
    expect(el.style.getPropertyValue('--wgfx-noise')).toBe('0');
  });

  it('warns and ignores an unknown preset', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    glass(el, { preset: 'neon' as never });
    expect(warn).toHaveBeenCalledOnce();
    expect(PRESETS.some((p) => el.classList.contains(`wgfx--${p}`))).toBe(false);
  });
});

describe('update()', () => {
  it('merges options, switches presets and resets values set to undefined', () => {
    const g = glass(el, { preset: 'light', blur: 10, tint: 'blue' });
    g.update({ preset: 'dark', blur: undefined });
    expect(el.classList.contains('wgfx--light')).toBe(false);
    expect(el.classList.contains('wgfx--dark')).toBe(true);
    expect(el.style.getPropertyValue('--wgfx-blur')).toBe('');
    expect(el.style.getPropertyValue('--wgfx-tint')).toBe('blue');
  });

  it('leaves custom properties it did not set alone', () => {
    el.style.setProperty('--wgfx-blur', '4px');
    glass(el, { tint: 'red' });
    expect(el.style.getPropertyValue('--wgfx-blur')).toBe('4px');
  });

  it('refuses to update a destroyed instance', () => {
    const g = glass(el);
    g.destroy();
    expect(() => g.update({ blur: 1 })).toThrow(/destroyed/);
  });
});

describe('destroy()', () => {
  it('removes everything it added and nothing else', () => {
    const g = glass(el, { preset: 'dark', blur: 20, noise: 0.2 });
    g.destroy();
    expect(el.className).toBe('mine');
    expect(el.style.getPropertyValue('--wgfx-blur')).toBe('');
    expect(el.style.getPropertyValue('--wgfx-noise')).toBe('');
    expect(el.style.color).toBe('red');
  });

  it('keeps the base class if the element already had it', () => {
    el.classList.add('wgfx');
    glass(el).destroy();
    expect(el.classList.contains('wgfx')).toBe(true);
  });

  it('can be called twice', () => {
    const g = glass(el);
    g.destroy();
    expect(() => g.destroy()).not.toThrow();
  });
});

describe('glassAll()', () => {
  it('applies to every match', () => {
    const list = glassAll('.g', { preset: 'clear' });
    expect(list).toHaveLength(2);
    expect(list.every((g) => g.element.classList.contains('wgfx--clear'))).toBe(true);
  });
});

describe('styles', () => {
  it('injects the stylesheet once', () => {
    glass(el);
    glass(el);
    injectStyles();
    const styles = document.querySelectorAll('#webglassfx-styles');
    expect(styles).toHaveLength(1);
    expect(styles[0].textContent).toContain('.wgfx--frosted');
  });

  it('still injects when the page only has its own rules that mention wgfx classes', () => {
    document.head.innerHTML = '<style>.wgfx--frosted h2 { color: red }</style>';
    glass(el);
    expect(document.getElementById('webglassfx-styles')).not.toBeNull();
  });

  it('skips injection when the stylesheet is already loaded', async () => {
    const { stylesheet } = await import('../src');
    document.head.innerHTML = `<style>${stylesheet}</style>`;
    glass(el);
    expect(document.getElementById('webglassfx-styles')).toBeNull();
  });

  it('does not inject when disabled', () => {
    configure({ injectStyles: false });
    glass(el);
    expect(document.getElementById('webglassfx-styles')).toBeNull();
  });
});

describe('support', () => {
  it('returns booleans without throwing', () => {
    for (const check of Object.values(support)) expect(typeof check()).toBe('boolean');
  });
});
