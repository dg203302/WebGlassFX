import { glass } from './glass.js';
import { Spring, SPRINGS } from './spring.js';
import { support } from './support.js';
import { startTicking, stopTicking } from './ticker.js';
import type { GlassInstance, GlassOptions } from './types.js';

export interface GlassSelectOptions {
  /** Glass for the dropdown panel. Default: dark preset with light-follow. */
  popup?: GlassOptions;
  /** Glass for the trigger button. Default: dark preset with highlight + press. */
  button?: GlassOptions;
}

export interface GlassSelectInstance {
  readonly select: HTMLSelectElement;
  /** The wrapper that replaces the select visually. */
  readonly element: HTMLElement;
  open(): void;
  close(): void;
  /** Rebuild the options from the <select> (done automatically when its options change). */
  refresh(): void;
  /** Restore the plain <select>. */
  destroy(): void;
}

let uid = 0;

/** A label's own text, without the controls it may wrap. */
function labelText(label: HTMLLabelElement | undefined): string | null {
  if (!label) return null;
  const copy = label.cloneNode(true) as HTMLElement;
  for (const c of Array.from(copy.querySelectorAll('select, input, textarea, button, output, .wgfx-select'))) c.remove();
  return copy.textContent?.replace(/\s+/g, ' ').trim() || null;
}

/**
 * Upgrades a native <select> to a glass dropdown: an animated panel, a liquid
 * pill that slides to the active option, full keyboard support and ARIA
 * (combobox + listbox). The <select> stays in the DOM and in sync, so forms,
 * `value` and `change`/`input` listeners keep working.
 *
 * @example
 * glassSelect('#preset', { popup: { preset: 'liquid' } });
 */
export function glassSelect(target: HTMLSelectElement | string, options: GlassSelectOptions = {}): GlassSelectInstance {
  const found = typeof target === 'string' ? document.querySelector<HTMLSelectElement>(target) : target;
  if (!found || found.tagName !== 'SELECT') throw new Error(`[webglassfx] glassSelect needs a <select>, got "${String(target)}".`);
  const select: HTMLSelectElement = found;
  if (select.multiple) throw new Error('[webglassfx] glassSelect does not support <select multiple>.');

  const doc = select.ownerDocument;
  const id = `wgfx-select-${++uid}`;
  const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, attrs: Record<string, string> = {}) => {
    const el = doc.createElement(tag);
    el.className = cls;
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    return el;
  };

  // ---------- DOM ----------
  const wrapper = h('div', 'wgfx-select');
  const button = h('button', 'wgfx-select__button', {
    type: 'button',
    role: 'combobox',
    'aria-haspopup': 'listbox',
    'aria-expanded': 'false',
    'aria-controls': `${id}-list`,
  });
  const label = h('span', 'wgfx-select__value');
  const chevron = h('span', 'wgfx-select__chevron', { 'aria-hidden': 'true' });
  button.append(label, chevron);
  const popup = h('div', 'wgfx-select__popup', { role: 'listbox', id: `${id}-list`, tabindex: '-1' });
  popup.hidden = true;
  const indicator = h('div', 'wgfx-select__indicator', { 'aria-hidden': 'true' });

  // Label the combobox the same way the select is labelled.
  const labelledBy = select.getAttribute('aria-labelledby');
  const ariaLabel = select.getAttribute('aria-label') ?? labelText(select.labels?.[0]);
  if (labelledBy) button.setAttribute('aria-labelledby', labelledBy);
  else if (ariaLabel) button.setAttribute('aria-label', ariaLabel);
  popup.setAttribute('aria-label', ariaLabel ?? 'Options');

  const prev = { tabIndex: select.tabIndex, ariaHidden: select.getAttribute('aria-hidden') };
  select.parentNode!.insertBefore(wrapper, select);
  wrapper.append(select, button, popup);
  select.classList.add('wgfx-select__native');
  select.tabIndex = -1;
  select.setAttribute('aria-hidden', 'true');

  // A <label for> pointing at the select should focus the new button.
  const onLabelClick = (e: Event) => {
    e.preventDefault();
    button.focus();
  };
  const labels = Array.from(select.labels ?? []);
  for (const l of labels) l.addEventListener('click', onLabelClick);

  const buttonGlass: GlassInstance = glass(button, {
    preset: 'dark',
    radius: 12,
    animate: { highlight: true, press: 0.04 },
    ...options.button,
  });
  const popupGlass: GlassInstance = glass(popup, {
    preset: 'dark',
    radius: 14,
    animate: { highlight: true },
    ...options.popup,
  });

  // ---------- Options ----------
  let items: { el: HTMLElement; option: HTMLOptionElement }[] = [];
  let active = -1;

  function refresh(): void {
    popup.replaceChildren(indicator);
    items = [];
    let n = 0;
    const addOption = (option: HTMLOptionElement, parent: HTMLElement) => {
      const el = h('div', 'wgfx-select__option', { role: 'option', id: `${id}-opt-${n++}` });
      el.textContent = option.label || option.text;
      if (option.disabled) el.setAttribute('aria-disabled', 'true');
      const index = items.length;
      el.addEventListener('pointerenter', () => setActive(index));
      el.addEventListener('click', () => choose(index));
      parent.append(el);
      items.push({ el, option });
    };
    for (const child of Array.from(select.children)) {
      if (child instanceof HTMLOptGroupElement) {
        const group = h('div', 'wgfx-select__group', { role: 'group', 'aria-label': child.label });
        const title = h('div', 'wgfx-select__group-label', { 'aria-hidden': 'true' });
        title.textContent = child.label;
        group.append(title);
        for (const o of Array.from(child.children)) if (o instanceof HTMLOptionElement) addOption(o, group);
        popup.append(group);
      } else if (child instanceof HTMLOptionElement) {
        addOption(child, popup);
      }
    }
    syncFromSelect();
  }

  function syncFromSelect(): void {
    const selected = select.selectedIndex >= 0 ? select.options[select.selectedIndex] : null;
    label.textContent = selected ? selected.label || selected.text : '';
    for (const it of items) it.el.setAttribute('aria-selected', String(it.option === selected));
    button.disabled = select.disabled;
  }

  // ---------- Sliding indicator ----------
  const ind = { y: new Spring(0, SPRINGS.follow, 0.05), h: new Spring(0, SPRINGS.follow, 0.05), o: new Spring(0, SPRINGS.default) };
  const tick = (dt: number) => {
    let moving = false;
    for (const s of Object.values(ind)) if (s.step(dt)) moving = true;
    indicator.style.transform = `translateY(${ind.y.value}px)`;
    indicator.style.height = `${Math.max(0, ind.h.value)}px`;
    indicator.style.opacity = String(Math.min(1, Math.max(0, ind.o.value)));
    return moving;
  };

  function setActive(index: number, instant = false): void {
    const it = items[index];
    if (!it || it.option.disabled) return;
    active = index;
    for (const [i, x] of items.entries()) x.el.classList.toggle('is-active', i === index);
    button.setAttribute('aria-activedescendant', it.el.id);
    it.el.scrollIntoView?.({ block: 'nearest' });
    const y = it.el.offsetTop;
    const height = it.el.offsetHeight;
    if (instant || support.prefersReducedMotion()) {
      ind.y.jump(y);
      ind.h.jump(height);
      ind.o.jump(1);
    } else {
      ind.y.target = y;
      ind.h.target = height;
      ind.o.target = 1;
    }
    startTicking(tick);
  }

  function move(delta: number): void {
    if (!items.length) return;
    let i = active;
    for (let step = 0; step < items.length; step++) {
      i = (i + delta + items.length) % items.length;
      if (!items[i].option.disabled) return setActive(i);
    }
  }

  function edge(last: boolean): void {
    const order = last ? [...items.keys()].reverse() : [...items.keys()];
    const i = order.find((k) => !items[k].option.disabled);
    if (i !== undefined) setActive(i);
  }

  // ---------- Open / close ----------
  let isOpen = false;

  function place(): void {
    const rect = button.getBoundingClientRect();
    const space = (doc.defaultView?.innerHeight ?? 0) - rect.bottom;
    const above = space < Math.min(popup.scrollHeight, 280) + 12 && rect.top > space;
    popup.classList.toggle('is-above', above);
  }

  function open(): void {
    if (isOpen || select.disabled) return;
    isOpen = true;
    popup.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    wrapper.classList.add('is-open');
    place();
    const selected = items.findIndex((it) => it.option.selected);
    setActive(selected >= 0 ? selected : 0, true);
    void popupGlass.enter();
    doc.addEventListener('pointerdown', onOutside, true);
  }

  function close(focusButton = false): void {
    if (!isOpen) return;
    isOpen = false;
    button.setAttribute('aria-expanded', 'false');
    button.removeAttribute('aria-activedescendant');
    wrapper.classList.remove('is-open');
    doc.removeEventListener('pointerdown', onOutside, true);
    void popupGlass.exit().then(() => {
      if (!isOpen) popup.hidden = true;
    });
    if (focusButton) button.focus();
  }

  function choose(index: number): void {
    const it = items[index];
    if (!it || it.option.disabled) return;
    if (!it.option.selected) {
      select.value = it.option.value;
      it.option.selected = true;
      syncFromSelect();
      select.dispatchEvent(new Event('input', { bubbles: true }));
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }
    close(true);
  }

  const onOutside = (e: Event) => {
    if (!wrapper.contains(e.target as Node)) close();
  };

  // ---------- Keyboard (WAI-ARIA select-only combobox) ----------
  let typed = '';
  let typedAt = 0;
  function typeahead(char: string): void {
    const now = Date.now();
    typed = now - typedAt > 600 ? char : typed + char;
    typedAt = now;
    const start = typed.length === 1 ? active + 1 : active;
    for (let k = 0; k < items.length; k++) {
      const i = (start + k) % items.length;
      if (!items[i].option.disabled && items[i].el.textContent!.toLowerCase().startsWith(typed)) {
        if (!isOpen) open();
        return setActive(i);
      }
    }
  }

  const onKey = (e: KeyboardEvent) => {
    const { key } = e;
    if (!isOpen) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(key)) {
        e.preventDefault();
        open();
        if (key === 'ArrowUp') move(-1);
      } else if (key === 'Home' || key === 'End') {
        e.preventDefault();
        open();
        edge(key === 'End');
      } else if (key.length === 1 && /\S/.test(key)) {
        typeahead(key.toLowerCase());
      }
      return;
    }
    switch (key) {
      case 'ArrowDown': e.preventDefault(); move(1); break;
      case 'ArrowUp': e.preventDefault(); if (e.altKey) choose(active); else move(-1); break;
      case 'Home': case 'PageUp': e.preventDefault(); edge(false); break;
      case 'End': case 'PageDown': e.preventDefault(); edge(true); break;
      case 'Enter': case ' ': e.preventDefault(); choose(active); break;
      case 'Escape': e.preventDefault(); close(true); break;
      case 'Tab': choose(active); break;
      default:
        if (key.length === 1 && /\S/.test(key)) typeahead(key.toLowerCase());
    }
  };

  const onButtonClick = () => (isOpen ? close() : open());
  const onSelectChange = () => syncFromSelect(); // value set from outside, form.reset(), etc.

  button.addEventListener('click', onButtonClick);
  button.addEventListener('keydown', onKey);
  button.addEventListener('blur', () => setTimeout(() => {
    if (isOpen && !wrapper.contains(doc.activeElement)) close();
  }));
  select.addEventListener('change', onSelectChange);
  select.form?.addEventListener('reset', () => setTimeout(syncFromSelect));

  const observer = typeof MutationObserver !== 'undefined' ? new MutationObserver(() => refresh()) : null;
  observer?.observe(select, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled', 'label'] });

  refresh();

  return {
    select,
    element: wrapper,
    open,
    close: () => close(),
    refresh,
    destroy() {
      observer?.disconnect();
      stopTicking(tick);
      doc.removeEventListener('pointerdown', onOutside, true);
      for (const l of labels) l.removeEventListener('click', onLabelClick);
      select.removeEventListener('change', onSelectChange);
      buttonGlass.destroy();
      popupGlass.destroy();
      wrapper.parentNode?.insertBefore(select, wrapper);
      wrapper.remove();
      select.classList.remove('wgfx-select__native');
      select.tabIndex = prev.tabIndex;
      if (prev.ariaHidden === null) select.removeAttribute('aria-hidden');
      else select.setAttribute('aria-hidden', prev.ariaHidden);
    },
  };
}
