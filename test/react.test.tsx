import { act, createRef, StrictMode, useRef } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Glass, useGlass, type GlassHandle } from '../src/react';

// Tell React this is a test environment so act() works without warnings.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLElement;
let root: Root;

beforeEach(() => {
  document.head.innerHTML = '';
  document.body.innerHTML = '<div id="root"></div>';
  container = document.getElementById('root')!;
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
});

const render = (node: React.ReactNode) => act(() => root.render(node));

describe('<Glass>', () => {
  it('renders glass with DOM props passed through', () => {
    render(<Glass preset="frosted" blur={24} className="card" id="g" data-x="1">Hello</Glass>);
    const el = container.querySelector('#g') as HTMLElement;
    expect(el.tagName).toBe('DIV');
    expect(el.className).toBe('card wgfx wgfx--frosted');
    expect(el.dataset.x).toBe('1');
    expect(el.textContent).toBe('Hello');
    expect(el.style.getPropertyValue('--wgfx-blur')).toBe('24px');
    expect(el.hasAttribute('blur')).toBe(false); // options are not leaked as attributes
  });

  it('renders another element with as', () => {
    render(<Glass as="button" preset="dark" />);
    expect(container.firstElementChild!.tagName).toBe('BUTTON');
  });

  it('updates when props change, and resets props that are removed', () => {
    render(<Glass id="g" preset="light" blur={10} />);
    render(<Glass id="g" preset="dark" />);
    const el = container.querySelector('#g') as HTMLElement;
    expect(el.className).toBe('wgfx wgfx--dark');
    expect(el.style.getPropertyValue('--wgfx-blur')).toBe('');
  });

  it('keeps its glass classes across re-renders', () => {
    render(<Glass id="g" preset="clear" className="a" />);
    render(<Glass id="g" preset="clear" className="b" />);
    expect(container.querySelector('#g')!.className).toBe('b wgfx wgfx--clear');
  });

  it('exposes a handle with the element and animations', async () => {
    const ref = createRef<GlassHandle>();
    render(<Glass ref={ref} />);
    expect(ref.current!.element).toBe(container.firstElementChild);
    expect(ref.current!.liquid).toBe(false);
    await expect(ref.current!.morph(() => {})).resolves.toBeUndefined();
  });

  it('survives StrictMode double effects', () => {
    render(
      <StrictMode>
        <Glass id="g" preset="frosted" animate={{ tilt: 5 }} />
      </StrictMode>,
    );
    const el = container.querySelector('#g') as HTMLElement;
    expect(el.className).toBe('wgfx wgfx--frosted');
    expect(el.hasAttribute('data-wgfx-motion')).toBe(true);
  });

  it('cleans up on unmount', () => {
    render(<Glass id="g" animate />);
    const el = container.querySelector('#g') as HTMLElement;
    render(null);
    expect(el.hasAttribute('data-wgfx-motion')).toBe(false);
  });

  it('server-renders frosted glass classes before hydration', () => {
    const html = renderToString(<Glass preset="frosted" className="card">Hi</Glass>);
    expect(html).toBe('<div class="card wgfx wgfx--frosted">Hi</div>');
  });
});

describe('useGlass()', () => {
  it('applies glass to a ref', () => {
    function Card() {
      const ref = useRef<HTMLDivElement>(null);
      useGlass(ref, { preset: 'dark', radius: 12 });
      return <div ref={ref} id="c" />;
    }
    render(<Card />);
    const el = container.querySelector('#c') as HTMLElement;
    expect(el.classList.contains('wgfx--dark')).toBe(true);
    expect(el.style.getPropertyValue('--wgfx-radius')).toBe('12px');
  });
});
