import { act, createRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../src/element';
import { glassExpand, support } from '../src';
import { GlassExpand, type GlassExpandHandle } from '../src/react';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Deterministic frames, as in motion.test.ts.
let queue: FrameRequestCallback[] = [];
let now = 0;
const settle = () => {
  for (let i = 0; i < 3000 && queue.length; i++) {
    now += 16;
    const run = queue;
    queue = [];
    for (const cb of run) cb(now);
  }
};

beforeEach(() => {
  queue = [];
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => queue.push(cb));
  vi.stubGlobal('cancelAnimationFrame', () => {});
  document.head.innerHTML = '';
  document.body.innerHTML = '';
  document.documentElement.style.overflow = '';
});

afterEach(() => {
  settle();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function setup() {
  document.body.innerHTML = `
    <div id="card">Wi-Fi</div>
    <div id="details" hidden><h2>Network</h2><button id="inner">Inner</button><button data-wgfx-close id="done">Done</button></div>`;
  return glassExpand('#card', { content: '#details' });
}

describe('glassExpand()', () => {
  it('turns the trigger into an accessible button and builds a labelled dialog', () => {
    const x = setup();
    const card = document.getElementById('card')!;
    expect(card.getAttribute('role')).toBe('button');
    expect(card.tabIndex).toBe(0);
    expect(card.getAttribute('aria-haspopup')).toBe('dialog');
    expect(card.getAttribute('aria-expanded')).toBe('false');
    expect(x.panel.tagName).toBe('DIALOG');
    expect(x.panel.classList.contains('wgfx')).toBe(true);
    expect(x.panel.getAttribute('aria-labelledby')).toBe(document.querySelector('h2')!.id);
    expect(x.panel.contains(document.getElementById('inner'))).toBe(true);
    expect(document.getElementById('details')!.hidden).toBe(false);
  });

  it('opens on click, animates, and settles with no leftover transform', async () => {
    const x = setup();
    const opened = vi.fn();
    x.trigger.addEventListener('wgfx-open', opened);
    x.trigger.dispatchEvent(new MouseEvent('click', { clientX: 5, clientY: 5, detail: 1, bubbles: true }));
    expect(x.isOpen).toBe(true);
    expect(x.panel.open).toBe(true);
    expect(opened).toHaveBeenCalledOnce();
    expect(x.trigger.getAttribute('aria-expanded')).toBe('true');
    // Crossfade: the card is still visible on the first frame and the panel is not.
    expect(x.trigger.style.opacity).toBe('1');
    expect(x.panel.style.opacity).toBe('0');
    expect(document.documentElement.style.overflow).toBe('hidden');
    expect(x.panel.style.transform).toContain('rotate');
    settle();
    await Promise.resolve();
    expect(x.panel.style.transform).toBe('');
    expect(x.panel.style.opacity).toBe('');
    expect(x.trigger.style.opacity).toBe('0');
  });

  it('closes from [data-wgfx-close], Escape (cancel) and the × button, restoring the page', async () => {
    const x = setup();
    for (const closeWith of [
      () => document.getElementById('done')!.click(),
      () => x.panel.dispatchEvent(new Event('cancel', { cancelable: true })),
      () => (x.panel.querySelector('.wgfx-expand__close') as HTMLElement).click(),
    ]) {
      const opening = x.open();
      settle();
      await opening;
      closeWith();
      settle();
      await Promise.resolve();
      await Promise.resolve();
      expect(x.isOpen).toBe(false);
      expect(x.panel.open).toBe(false);
      expect(x.trigger.style.opacity).toBe('');
      expect(document.documentElement.style.overflow).toBe('');
    }
  });

  it('restores page scrolling when reopened while closing', async () => {
    document.documentElement.style.overflow = 'auto';
    const x = setup();
    const first = x.open();
    settle();
    await first;
    void x.close(); // starts animating out
    const again = x.open(); // reopen before the close finishes
    settle();
    await again;
    const done = x.close();
    settle();
    await done;
    expect(document.documentElement.style.overflow).toBe('auto');
  });

  it('opens with Enter on a non-button trigger', () => {
    const x = setup();
    x.trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(x.isOpen).toBe(true);
  });

  it('jumps straight open with reduced motion', async () => {
    vi.spyOn(support, 'prefersReducedMotion').mockReturnValue(true);
    const x = setup();
    await x.open({ x: 0, y: 0 });
    expect(x.panel.style.transform).toBe('');
    expect(queue).toHaveLength(0);
  });

  it('destroy() puts everything back', () => {
    const x = setup();
    x.destroy();
    const card = document.getElementById('card')!;
    expect(card.hasAttribute('role')).toBe(false);
    expect(card.hasAttribute('tabindex')).toBe(false);
    expect(card.hasAttribute('aria-expanded')).toBe(false);
    expect(document.querySelector('dialog')).toBeNull();
    const details = document.getElementById('details')!;
    expect(details.parentElement).toBe(document.body);
    expect(details.hidden).toBe(true);
  });

  it('clones a <template> as content', () => {
    document.body.innerHTML = '<button id="b">Open</button><template id="t"><p class="from-template">Hi</p></template>';
    const x = glassExpand('#b', { content: '#t' });
    expect(x.panel.querySelector('.from-template')).not.toBeNull();
    // a native button keeps its own role
    expect(x.trigger.hasAttribute('role')).toBe(false);
  });

  it('throws clear errors', () => {
    expect(() => glassExpand('#nope', { content: 'body' })).toThrow(/no element matches/);
    document.body.innerHTML = '<div id="c"></div>';
    expect(() => glassExpand('#c', { content: '#nope' })).toThrow(/no content matches/);
  });
});

describe('<wgfx-expand>', () => {
  it('glasses the card and moves the content slot into the panel', async () => {
    document.body.innerHTML = `
      <wgfx-expand preset="frosted" panel-preset="liquid">
        <h3>Card</h3>
        <div slot="content"><p id="inside">Inside</p></div>
      </wgfx-expand>`;
    await Promise.resolve();
    const el = document.querySelector('wgfx-expand')!;
    expect(el.classList.contains('wgfx--frosted')).toBe(true);
    expect(el.instance).not.toBeNull();
    const dialog = document.querySelector('dialog.wgfx-expand')!;
    expect(dialog.classList.contains('wgfx--liquid')).toBe(true);
    expect(dialog.contains(document.getElementById('inside'))).toBe(true);

    el.remove();
    expect(document.querySelector('dialog')).toBeNull();
    expect(el.querySelector('#inside')).not.toBeNull(); // content returned home
  });
});

describe('<GlassExpand>', () => {
  it('renders React content into the panel and keeps it interactive', async () => {
    document.body.innerHTML = '<div id="root"></div>';
    const root = createRoot(document.getElementById('root')!);
    const ref = createRef<GlassExpandHandle>();
    const onOpenChange = vi.fn();

    function Counter() {
      const [n, setN] = useState(0);
      return <button id="count" onClick={() => setN(n + 1)}>{n}</button>;
    }

    act(() =>
      root.render(
        <GlassExpand ref={ref} id="card" preset="frosted" content={<Counter />} onOpenChange={onOpenChange}>
          Open me
        </GlassExpand>,
      ),
    );
    const card = document.getElementById('card')!;
    expect(card.className).toBe('wgfx-expand-trigger wgfx wgfx--frosted');
    const dialog = document.querySelector('dialog.wgfx-expand')!;
    const count = document.getElementById('count')!;
    expect(dialog.contains(count)).toBe(true);

    await act(async () => {
      const p = ref.current!.open();
      settle();
      await p;
    });
    expect(onOpenChange).toHaveBeenCalledWith(true);
    act(() => count.click());
    expect(count.textContent).toBe('1');

    act(() => root.unmount());
    expect(document.querySelector('dialog')).toBeNull();
  });
});
