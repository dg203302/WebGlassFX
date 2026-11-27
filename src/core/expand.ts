import { glass } from './glass.js';
import { Spring, type SpringConfig } from './spring.js';
import { support } from './support.js';
import { startTicking, stopTicking } from './ticker.js';
import type { GlassInstance, GlassOptions } from './types.js';

export interface GlassExpandOptions {
  /**
   * What the expanded panel shows: an element (moved into the panel) or a
   * <template> (cloned once). Anything works inside, including other glass
   * components, forms and buttons.
   */
  content: HTMLElement | string;
  /** Glass for the panel. Default: dark preset. */
  glass?: GlassOptions;
  /** Max tilt in degrees towards where the trigger was clicked. Default 18; 0 turns it off. */
  tilt?: number;
  /** Show a close (×) button in the corner. Default true. */
  closeButton?: boolean;
  /** Accessible name when the content has no heading. */
  label?: string;
}

export interface GlassExpandInstance {
  readonly trigger: HTMLElement;
  /** The expanded panel (a modal <dialog>). */
  readonly panel: HTMLDialogElement;
  readonly isOpen: boolean;
  /** Expand. `from` is the point (client coordinates) the tilt starts from. */
  open(from?: { x: number; y: number }): Promise<void>;
  close(): Promise<void>;
  toggle(): Promise<void>;
  destroy(): void;
}

const OPEN_SPRING: SpringConfig = { stiffness: 230, damping: 23, mass: 1 };
const CLOSE_SPRING: SpringConfig = { stiffness: 320, damping: 32, mass: 1 };
// Slower than the growth, so the tilt is still visible as the panel opens, then wobbles into place.
const TILT_SPRING: SpringConfig = { stiffness: 95, damping: 9, mass: 1 };
// Closing should feel decisive: no wobble.
const TILT_CLOSE_SPRING: SpringConfig = { stiffness: 320, damping: 32, mass: 1 };

let uid = 0;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

function resolveContent(content: HTMLElement | string, doc: Document): HTMLElement {
  const el = typeof content === 'string' ? doc.querySelector<HTMLElement>(content) : content;
  if (!el) throw new Error(`[webglassfx] glassExpand: no content matches "${String(content)}".`);
  if (el instanceof HTMLTemplateElement) {
    const wrap = doc.createElement('div');
    wrap.append(el.content.cloneNode(true));
    return wrap;
  }
  return el;
}

/**
 * Makes an element expand into a glass panel when activated, like an alert or
 * sheet that grows out of the card you touched. The panel springs from the
 * trigger's exact position and size, tilting from the point that was clicked,
 * then settles. It is a modal <dialog>: focus moves inside and is trapped,
 * the rest of the page is inert, Escape / clicking outside / the × button /
 * any [data-wgfx-close] element closes it, and focus returns to the trigger.
 *
 * @example
 * glassExpand('#card', { content: '#card-details', glass: { preset: 'liquid' } });
 */
export function glassExpand(target: HTMLElement | string, options: GlassExpandOptions): GlassExpandInstance {
  const found = typeof target === 'string' ? document.querySelector<HTMLElement>(target) : target;
  if (!found) throw new Error(`[webglassfx] glassExpand: no element matches "${String(target)}".`);
  const trigger: HTMLElement = found;
  const doc = trigger.ownerDocument;
  const id = `wgfx-expand-${++uid}`;
  const maxTilt = options.tilt ?? 18;

  // ---------- Panel ----------
  const panel = doc.createElement('dialog');
  panel.className = 'wgfx-expand';
  panel.id = id;
  const body = doc.createElement('div');
  body.className = 'wgfx-expand__body';
  const content = resolveContent(options.content, doc);
  const contentHome = content.parentNode ? { parent: content.parentNode, next: content.nextSibling } : null;
  const hadHidden = content.hidden;
  content.hidden = false;
  body.append(content);
  panel.append(body);

  let closeBtn: HTMLButtonElement | null = null;
  if (options.closeButton !== false) {
    closeBtn = doc.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'wgfx-expand__close';
    closeBtn.setAttribute('aria-label', 'Close');
    closeBtn.setAttribute('data-wgfx-close', '');
    panel.append(closeBtn);
  }
  doc.body.append(panel);

  const heading = content.querySelector('h1, h2, h3, h4, h5, h6');
  if (heading) {
    heading.id ||= `${id}-title`;
    panel.setAttribute('aria-labelledby', heading.id);
  } else {
    panel.setAttribute('aria-label', options.label ?? (trigger.textContent?.trim().slice(0, 80) || 'Details'));
  }

  const panelGlass: GlassInstance = glass(panel, { preset: 'dark', radius: 28, ...options.glass });

  // ---------- Trigger ----------
  const triggerPrev = {
    role: trigger.getAttribute('role'),
    tabindex: trigger.getAttribute('tabindex'),
    opacity: trigger.style.opacity,
  };
  const nativelyInteractive = /^(BUTTON|A|SUMMARY)$/.test(trigger.tagName);
  if (!nativelyInteractive) {
    if (!triggerPrev.role) trigger.setAttribute('role', 'button');
    if (triggerPrev.tabindex === null) trigger.tabIndex = 0;
  }
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-controls', id);
  trigger.classList.add('wgfx-expand-trigger');

  // ---------- Animation ----------
  const p = new Spring(0, OPEN_SPRING, 0.001);
  const rx = new Spring(0, TILT_SPRING, 0.01);
  const ry = new Spring(0, TILT_SPRING, 0.01);
  let from = { dx: 0, dy: 0, sx: 1, sy: 1 };
  /** Where the trigger was touched, 0–1 across it. The panel grows and tilts from this point. */
  let origin = { u: 0.5, v: 0.5 };
  let startTilt = { x: 0, y: 0 };
  let isOpen = false;
  let settle: (() => void) | null = null;
  let htmlOverflow = '';
  let scrollLocked = false; // stays true from open until a close fully finishes

  function measure(): void {
    const t = trigger.getBoundingClientRect();
    // The panel's own box, ignoring the transform we animate.
    const w = panel.offsetWidth;
    const h = panel.offsetHeight;
    const left = (doc.documentElement.clientWidth - w) / 2;
    const top = (doc.documentElement.clientHeight - h) / 2;
    // Scaling happens around the touched point (transform-origin), so line up
    // that point on the trigger with the same relative point on the panel.
    from = {
      dx: t.left + origin.u * t.width - (left + origin.u * w),
      dy: t.top + origin.v * t.height - (top + origin.v * h),
      sx: w ? t.width / w : 1,
      sy: h ? t.height / h : 1,
    };
  }

  function paint(): void {
    const k = p.value;
    const tx = from.dx * (1 - k);
    const ty = from.dy * (1 - k);
    const sx = lerp(from.sx, 1, k);
    const sy = lerp(from.sy, 1, k);
    panel.style.transformOrigin = `${origin.u * 100}% ${origin.v * 100}%`;
    panel.style.transform =
      `translate(${tx}px, ${ty}px) perspective(1100px) rotateX(${rx.value}deg) rotateY(${ry.value}deg) scale(${sx}, ${sy})`;
    // Content appears once the panel is mostly open, so it never looks squashed.
    body.style.opacity = String(clamp01((k - 0.55) / 0.4));
    // Crossfade with the real card near the small end, so the panel reads as the
    // card itself turning into the panel (and back), never as an empty slab.
    panel.style.opacity = String(clamp01(k / 0.3));
    trigger.style.opacity = String(1 - clamp01(k / 0.25));
    panel.style.setProperty('--wgfx-expand-progress', String(clamp01(k)));
  }

  /** While closing, finish as soon as the panel is back on the card; don't wait for the tilt. */
  let waitForTilt = true;

  function tick(dt: number): boolean {
    const growing = p.step(dt);
    const tilting = [rx.step(dt), ry.step(dt)].some(Boolean);
    paint();
    const done = !growing && (!waitForTilt || !tilting);
    if (done && settle) {
      const resolve = settle;
      settle = null;
      resolve();
    }
    return growing || (waitForTilt && tilting);
  }

  function animate(untilTiltSettles: boolean): Promise<void> {
    settle?.();
    waitForTilt = untilTiltSettles;
    return new Promise((resolve) => {
      settle = resolve;
      startTicking(tick);
    });
  }

  function cleanupStyles(): void {
    panel.style.removeProperty('transform');
    panel.style.removeProperty('transform-origin');
    panel.style.removeProperty('opacity');
    body.style.removeProperty('opacity');
  }

  async function open(point?: { x: number; y: number }): Promise<void> {
    if (isOpen) return;
    isOpen = true;
    trigger.setAttribute('aria-expanded', 'true');
    trigger.dispatchEvent(new CustomEvent('wgfx-open', { bubbles: true }));
    if (!scrollLocked) {
      // Reopening mid-close must not record our own 'hidden' as the original value.
      scrollLocked = true;
      htmlOverflow = doc.documentElement.style.overflow;
      doc.documentElement.style.overflow = 'hidden';
    }

    // Where it was touched: 0–1 across the trigger (centre for keyboard).
    const t = trigger.getBoundingClientRect();
    origin = {
      u: point && t.width ? clamp01((point.x - t.left) / t.width) : 0.5,
      v: point && t.height ? clamp01((point.y - t.top) / t.height) : 0.5,
    };

    panel.showModal();
    panel.classList.add('is-shown');
    measure();

    if (support.prefersReducedMotion()) {
      p.jump(1);
      paint();
      cleanupStyles();
      trigger.style.opacity = '0';
      return;
    }

    // Tilt so the touched side dips away, like pressing into the glass there.
    const u = origin.u * 2 - 1;
    const v = origin.v * 2 - 1;
    startTilt = { x: -v * maxTilt, y: u * maxTilt };
    p.config = OPEN_SPRING;
    p.jump(0);
    p.target = 1;
    rx.config = ry.config = TILT_SPRING;
    rx.jump(startTilt.x);
    ry.jump(startTilt.y);
    rx.target = 0;
    ry.target = 0;
    paint();
    await animate(true);
    if (isOpen) cleanupStyles();
  }

  async function close(): Promise<void> {
    if (!isOpen) return;
    isOpen = false;
    trigger.setAttribute('aria-expanded', 'false');
    panel.classList.remove('is-shown');

    if (!support.prefersReducedMotion()) {
      measure(); // the trigger may have moved
      p.config = CLOSE_SPRING;
      p.target = 0;
      // Land flat, so it lines up exactly with the card it fades into.
      rx.config = ry.config = TILT_CLOSE_SPRING;
      rx.target = 0;
      ry.target = 0;
      paint();
      await animate(false);
      if (isOpen) return; // reopened mid-close
    }
    panel.close();
    cleanupStyles();
    p.jump(0);
    trigger.style.opacity = triggerPrev.opacity;
    doc.documentElement.style.overflow = htmlOverflow;
    scrollLocked = false;
    trigger.dispatchEvent(new CustomEvent('wgfx-close', { bubbles: true }));
    trigger.focus({ preventScroll: true });
  }

  // ---------- Events ----------
  const onTriggerClick = (e: MouseEvent) => {
    if (e.defaultPrevented) return;
    // Keyboard "clicks" have no position (detail 0): open without tilt.
    void open(e.detail ? { x: e.clientX, y: e.clientY } : undefined);
  };
  const onTriggerKey = (e: KeyboardEvent) => {
    if (nativelyInteractive) return; // buttons already click on Enter/Space
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      void open();
    }
  };
  const onCancel = (e: Event) => {
    e.preventDefault(); // animate instead of closing instantly
    void close();
  };
  const onPanelClick = (e: MouseEvent) => {
    const t = e.target as Element;
    if (t.closest('[data-wgfx-close]')) {
      void close();
      return;
    }
    // Clicks on the ::backdrop are delivered to the dialog itself.
    if (t === panel) {
      const r = panel.getBoundingClientRect();
      const outside = e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      if (outside) void close();
    }
  };

  trigger.addEventListener('click', onTriggerClick);
  trigger.addEventListener('keydown', onTriggerKey);
  panel.addEventListener('cancel', onCancel);
  panel.addEventListener('click', onPanelClick);

  return {
    trigger,
    panel,
    get isOpen() {
      return isOpen;
    },
    open,
    close,
    toggle: () => (isOpen ? close() : open()),
    destroy() {
      stopTicking(tick);
      settle?.();
      if (panel.open) panel.close();
      if (scrollLocked) doc.documentElement.style.overflow = htmlOverflow;
      scrollLocked = false;
      isOpen = false;
      trigger.removeEventListener('click', onTriggerClick);
      trigger.removeEventListener('keydown', onTriggerKey);
      panelGlass.destroy();
      // Put the content back where it came from.
      if (contentHome) contentHome.parent.insertBefore(content, contentHome.next);
      content.hidden = hadHidden;
      panel.remove();
      trigger.style.opacity = triggerPrev.opacity;
      trigger.classList.remove('wgfx-expand-trigger');
      for (const a of ['aria-haspopup', 'aria-expanded', 'aria-controls']) trigger.removeAttribute(a);
      if (!nativelyInteractive) {
        if (triggerPrev.role === null) trigger.removeAttribute('role');
        if (triggerPrev.tabindex === null) trigger.removeAttribute('tabindex');
      }
    },
  };
}
