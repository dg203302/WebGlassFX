import { beforeEach, describe, expect, it } from 'vitest';
import '../src/element';
import { optionsFromAttributes } from '../src/element';

const make = (html: string) => {
  const host = document.createElement('div');
  host.innerHTML = html;
  return host.firstElementChild as HTMLElement;
};

describe('optionsFromAttributes()', () => {
  it('reads plain attributes, numbers and lengths', () => {
    const o = optionsFromAttributes(make('<x preset="dark" blur="20" radius="1rem" light-angle="90" noise="0.2" tint="red"></x>'));
    expect(o).toMatchObject({ preset: 'dark', blur: 20, radius: '1rem', lightAngle: 90, noise: 0.2, tint: 'red' });
  });

  it('lists every option, undefined when missing (so removal resets)', () => {
    const o = optionsFromAttributes(make('<x></x>'));
    expect('blur' in o && o.blur === undefined).toBe(true);
    expect(o.liquid).toBeUndefined();
    expect(o.animate).toBeUndefined();
  });

  it('liquid: bare, off, and tuning attributes', () => {
    expect(optionsFromAttributes(make('<x liquid></x>')).liquid).toBe(true);
    expect(optionsFromAttributes(make('<x liquid="false"></x>')).liquid).toBe(false);
    expect(optionsFromAttributes(make('<x refraction="0.8" liquid-blur="2"></x>')).liquid).toEqual({ refraction: 0.8, blur: 2 });
  });

  it('animate: bare, off, token list and amounts', () => {
    expect(optionsFromAttributes(make('<x animate></x>')).animate).toBe(true);
    expect(optionsFromAttributes(make('<x animate="false"></x>')).animate).toBe(false);
    expect(optionsFromAttributes(make('<x animate="tilt press"></x>')).animate).toEqual({ tilt: true, press: true });
    expect(optionsFromAttributes(make('<x tilt="8"></x>')).animate).toEqual({ tilt: 8 });
    expect(optionsFromAttributes(make('<x animate="highlight" press="0.1"></x>')).animate).toEqual({ highlight: true, press: 0.1 });
  });
});

describe('<wgfx-glass>', () => {
  beforeEach(() => {
    document.head.innerHTML = '';
    document.body.innerHTML = '';
  });

  it('becomes glass when connected and cleans up when removed', () => {
    document.body.innerHTML = '<wgfx-glass preset="frosted" blur="24">Hi</wgfx-glass>';
    const el = document.querySelector('wgfx-glass')!;
    expect(el.classList.contains('wgfx')).toBe(true);
    expect(el.classList.contains('wgfx--frosted')).toBe(true);
    expect(el.style.getPropertyValue('--wgfx-blur')).toBe('24px');
    expect(el.glass).not.toBeNull();

    el.remove();
    expect(el.classList.contains('wgfx')).toBe(false);
    expect(el.glass).toBeNull();
  });

  it('follows attribute changes, including removal', () => {
    document.body.innerHTML = '<wgfx-glass preset="light" blur="10"></wgfx-glass>';
    const el = document.querySelector('wgfx-glass')!;
    el.setAttribute('preset', 'dark');
    el.removeAttribute('blur');
    expect(el.classList.contains('wgfx--dark')).toBe(true);
    expect(el.classList.contains('wgfx--light')).toBe(false);
    expect(el.style.getPropertyValue('--wgfx-blur')).toBe('');
  });

  it('accepts options from JS on top of attributes', () => {
    document.body.innerHTML = '<wgfx-glass preset="light"></wgfx-glass>';
    const el = document.querySelector('wgfx-glass')!;
    el.options = { radius: 40 };
    expect(el.style.getPropertyValue('--wgfx-radius')).toBe('40px');
    el.options = {};
    expect(el.style.getPropertyValue('--wgfx-radius')).toBe('');
    expect(el.classList.contains('wgfx--light')).toBe(true);
  });

  it('turns on animations from the animate attribute', () => {
    document.body.innerHTML = '<wgfx-glass animate="tilt"></wgfx-glass>';
    expect(document.querySelector('wgfx-glass')!.hasAttribute('data-wgfx-motion')).toBe(true);
  });

  it('works when created with createElement', () => {
    const el = document.createElement('wgfx-glass');
    el.setAttribute('preset', 'clear');
    document.body.append(el);
    expect(el.classList.contains('wgfx--clear')).toBe(true);
  });
});

describe('<wgfx-select>', () => {
  it('upgrades the select inside it', async () => {
    document.body.innerHTML = '<wgfx-select preset="liquid"><select><option>a</option><option>b</option></select></wgfx-select>';
    await Promise.resolve();
    const el = document.querySelector('wgfx-select')!;
    expect(el.instance).not.toBeNull();
    expect(el.querySelector('[role="combobox"]')).not.toBeNull();
    expect(el.querySelectorAll('[role="option"]')).toHaveLength(2);
    expect(el.querySelector('.wgfx-select__popup')!.classList.contains('wgfx--liquid')).toBe(true);

    el.remove();
    expect(el.querySelector('[role="combobox"]')).toBeNull();
    expect(el.querySelector('select')).not.toBeNull();
  });
});
