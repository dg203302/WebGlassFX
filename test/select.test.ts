import { beforeEach, describe, expect, it, vi } from 'vitest';
import { glassSelect } from '../src';

let select: HTMLSelectElement;
const q = <T extends Element = HTMLElement>(s: string) => document.querySelector<T>(s)!;
const key = (k: string, extra: KeyboardEventInit = {}) =>
  q('[role="combobox"]').dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, ...extra }));

beforeEach(() => {
  document.head.innerHTML = '';
  document.body.innerHTML = `
    <form id="f">
      <label>Fruit
        <select name="fruit">
          <option value="a">Apple</option>
          <option value="b" selected>Banana</option>
          <option value="c" disabled>Cherry</option>
          <optgroup label="More"><option value="d">Date</option></optgroup>
        </select>
      </label>
    </form>`;
  select = q<HTMLSelectElement>('select');
});

describe('glassSelect()', () => {
  it('builds an accessible combobox + listbox and keeps the select in the form', () => {
    glassSelect(select);
    const button = q('[role="combobox"]');
    const list = q('[role="listbox"]');
    expect(button.getAttribute('aria-controls')).toBe(list.id);
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(button.getAttribute('aria-label')).toBe('Fruit');
    expect(button.textContent).toBe('Banana');
    expect(document.querySelectorAll('[role="option"]')).toHaveLength(4);
    expect(q('[role="group"]').getAttribute('aria-label')).toBe('More');
    expect(q('[aria-disabled="true"]').textContent).toBe('Cherry');
    expect(select.form!.id).toBe('f');
    expect(select.getAttribute('aria-hidden')).toBe('true');
  });

  it('opens on click and selects with the mouse, firing input and change', () => {
    glassSelect(select);
    const onChange = vi.fn();
    const onInput = vi.fn();
    select.addEventListener('change', onChange);
    select.addEventListener('input', onInput);

    q('[role="combobox"]').click();
    expect(q('[role="combobox"]').getAttribute('aria-expanded')).toBe('true');
    expect(q('[role="listbox"]').hidden).toBe(false);

    (document.querySelectorAll('[role="option"]')[0] as HTMLElement).click();
    expect(select.value).toBe('a');
    expect(onChange).toHaveBeenCalledOnce();
    expect(onInput).toHaveBeenCalledOnce();
    expect(q('[role="combobox"]').textContent).toBe('Apple');
    expect(q('[role="combobox"]').getAttribute('aria-expanded')).toBe('false');
  });

  it('supports the keyboard, skipping disabled options', () => {
    glassSelect(select);
    key('ArrowDown'); // opens on Banana
    const active = () => document.getElementById(q('[role="combobox"]').getAttribute('aria-activedescendant')!)!.textContent;
    expect(active()).toBe('Banana');
    key('ArrowDown'); // Cherry is disabled → Date
    expect(active()).toBe('Date');
    key('Home');
    expect(active()).toBe('Apple');
    key('End');
    expect(active()).toBe('Date');
    key('Enter');
    expect(select.value).toBe('d');
    expect(q('[role="combobox"]').getAttribute('aria-expanded')).toBe('false');
  });

  it('closes with Escape without changing the value', () => {
    glassSelect(select);
    key('ArrowDown');
    key('ArrowUp');
    key('Escape');
    expect(select.value).toBe('b');
    expect(q('[role="combobox"]').getAttribute('aria-expanded')).toBe('false');
  });

  it('jumps by typing', () => {
    glassSelect(select);
    key('d');
    expect(q('[role="combobox"]').getAttribute('aria-expanded')).toBe('true');
    key('Enter');
    expect(select.value).toBe('d');
  });

  it('closes when clicking outside', () => {
    glassSelect(select);
    q('[role="combobox"]').click();
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(q('[role="combobox"]').getAttribute('aria-expanded')).toBe('false');
  });

  it('follows changes made to the select from outside', () => {
    glassSelect(select);
    select.value = 'a';
    select.dispatchEvent(new Event('change'));
    expect(q('[role="combobox"]').textContent).toBe('Apple');
  });

  it('rebuilds when options change', async () => {
    glassSelect(select);
    const o = document.createElement('option');
    o.value = 'e';
    o.textContent = 'Elder';
    select.append(o);
    await new Promise((r) => setTimeout(r));
    expect(document.querySelectorAll('[role="option"]')).toHaveLength(5);
  });

  it('destroy() puts the plain select back', () => {
    const s = glassSelect(select);
    s.destroy();
    expect(document.querySelector('.wgfx-select')).toBeNull();
    expect(select.parentElement!.tagName).toBe('LABEL');
    expect(select.hasAttribute('aria-hidden')).toBe(false);
    expect(select.classList.contains('wgfx-select__native')).toBe(false);
  });

  it('rejects things it cannot handle', () => {
    expect(() => glassSelect('#nope')).toThrow(/needs a <select>/);
    select.multiple = true;
    expect(() => glassSelect(select)).toThrow(/multiple/);
  });
});
