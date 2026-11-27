import {
  createElement,
  forwardRef,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type HTMLAttributes,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import {
  glass,
  glassBubbles,
  glassExpand,
  type BubblesInstance,
  type BubblesOptions,
  type GlassExpandInstance,
  type GlassInstance,
  type GlassOptions,
} from 'webglassfx';

const OPTION_KEYS = [
  'preset', 'blur', 'saturate', 'tint', 'fallback', 'border', 'borderWidth', 'highlight',
  'lightAngle', 'radius', 'shadow', 'noise', 'liquid', 'animate',
] as const satisfies readonly (keyof GlassOptions)[];
const OPTION_SET = new Set<string>(OPTION_KEYS);

// useLayoutEffect warns during SSR; glass only exists in the browser anyway.
const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

/** Every option key present, so that dropping a prop resets that option. */
function complete(options: GlassOptions): GlassOptions {
  const out: Record<string, unknown> = {};
  for (const k of OPTION_KEYS) out[k] = options[k];
  return out as GlassOptions;
}

/**
 * Turn the element behind `ref` into glass for as long as the component is
 * mounted. Options can change freely between renders.
 *
 * @example
 * const ref = useRef<HTMLDivElement>(null);
 * const glassRef = useGlass(ref, { preset: 'liquid', animate: true });
 */
export function useGlass(ref: RefObject<HTMLElement | null>, options: GlassOptions = {}): RefObject<GlassInstance | null> {
  const instance = useRef<GlassInstance | null>(null);
  const latest = useRef(options);
  latest.current = options;
  const key = JSON.stringify(options);

  useIsomorphicLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    instance.current = glass(el, latest.current);
    return () => {
      instance.current?.destroy();
      instance.current = null;
    };
  }, [ref]);

  useIsomorphicLayoutEffect(() => {
    instance.current?.update(complete(latest.current));
  }, [key]);

  return instance;
}

/** What a ref on <Glass> gives you. */
export interface GlassHandle {
  readonly element: HTMLElement | null;
  readonly liquid: boolean;
  enter(): Promise<void>;
  exit(): Promise<void>;
  morph(change: () => void): Promise<void>;
}

export type GlassProps = GlassOptions &
  Omit<HTMLAttributes<HTMLElement>, keyof GlassOptions> & {
    /** Element to render. Default "div". */
    as?: string;
    children?: ReactNode;
  };

/**
 * A glass element.
 *
 * @example
 * <Glass preset="liquid" animate className="card">Hello</Glass>
 */
export const Glass = forwardRef<GlassHandle, GlassProps>(function Glass({ as = 'div', className, ...rest }, ref) {
  const options: Record<string, unknown> = {};
  const dom: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(rest)) (OPTION_SET.has(k) ? options : dom)[k] = v;
  const opts = options as GlassOptions;

  const elRef = useRef<HTMLElement>(null);
  const instance = useGlass(elRef, opts);

  useImperativeHandle(
    ref,
    () => ({
      get element() {
        return elRef.current;
      },
      get liquid() {
        return instance.current?.liquid ?? false;
      },
      enter: () => instance.current?.enter() ?? Promise.resolve(),
      exit: () => instance.current?.exit() ?? Promise.resolve(),
      morph: (change) => {
        if (instance.current) return instance.current.morph(change);
        change();
        return Promise.resolve();
      },
    }),
    [instance],
  );

  // React owns className, so it renders the glass classes itself: they survive
  // re-renders, and server-rendered HTML is already frosted glass before hydration.
  const classes = [className, 'wgfx', opts.preset && `wgfx--${opts.preset}`].filter(Boolean).join(' ');
  return createElement(as, { ...dom, ref: elRef, className: classes });
});

// ---------- GlassExpand ----------

export interface GlassExpandHandle extends GlassHandle {
  readonly isOpen: boolean;
  open(): Promise<void>;
  close(): Promise<void>;
  toggle(): Promise<void>;
}

// HTML's own `content` attribute (a string, for <meta>) is replaced by the panel content.
export type GlassExpandProps = Omit<GlassProps, 'content'> & {
  /** What the expanded panel shows. Rendered by React through a portal, so state and events work as usual. */
  content: ReactNode;
  /** Glass for the panel (read when the component mounts). Default: dark preset. */
  panel?: GlassOptions;
  /** Max tilt in degrees towards where the card was clicked. Default 18. */
  expandTilt?: number;
  /** Show the × button. Default true. */
  closeButton?: boolean;
  /** Accessible name when the content has no heading. */
  label?: string;
  onOpenChange?: (open: boolean) => void;
};

/**
 * A glass card that expands into a panel (a modal dialog) when touched,
 * tilting from where it was clicked. `content` can hold anything, including
 * other glass components.
 *
 * @example
 * <GlassExpand preset="frosted" animate={{ press: true }} content={<Settings />}>
 *   <h3>Settings</h3>
 * </GlassExpand>
 */
export const GlassExpand = forwardRef<GlassExpandHandle, GlassExpandProps>(function GlassExpand(
  { content, panel, expandTilt, closeButton, label, onOpenChange, ...cardProps },
  ref,
) {
  const card = useRef<GlassHandle>(null);
  const expand = useRef<GlassExpandInstance | null>(null);
  // The panel's content lives in this container, which glassExpand moves into the dialog.
  const [container] = useState(() => (typeof document !== 'undefined' ? document.createElement('div') : null));
  const settings = useRef({ panel, expandTilt, closeButton, label });
  const onChange = useRef(onOpenChange);
  onChange.current = onOpenChange;

  useIsomorphicLayoutEffect(() => {
    const el = card.current?.element;
    if (!el || !container) return;
    const s = settings.current;
    expand.current = glassExpand(el, { content: container, glass: s.panel, tilt: s.expandTilt, closeButton: s.closeButton, label: s.label });
    const opened = () => onChange.current?.(true);
    const closed = () => onChange.current?.(false);
    el.addEventListener('wgfx-open', opened);
    el.addEventListener('wgfx-close', closed);
    return () => {
      el.removeEventListener('wgfx-open', opened);
      el.removeEventListener('wgfx-close', closed);
      expand.current?.destroy();
      expand.current = null;
    };
  }, [container]);

  useImperativeHandle(
    ref,
    () => ({
      get element() {
        return card.current?.element ?? null;
      },
      get liquid() {
        return card.current?.liquid ?? false;
      },
      get isOpen() {
        return expand.current?.isOpen ?? false;
      },
      enter: () => card.current?.enter() ?? Promise.resolve(),
      exit: () => card.current?.exit() ?? Promise.resolve(),
      morph: (change) => card.current?.morph(change) ?? Promise.resolve(),
      open: () => expand.current?.open() ?? Promise.resolve(),
      close: () => expand.current?.close() ?? Promise.resolve(),
      toggle: () => expand.current?.toggle() ?? Promise.resolve(),
    }),
    [],
  );

  return (
    <>
      {/* React owns className, so keep the class glassExpand adds to the card. */}
      <Glass ref={card} {...cardProps} className={[cardProps.className, 'wgfx-expand-trigger'].filter(Boolean).join(' ')} />
      {container && createPortal(content, container)}
    </>
  );
});

// ---------- GlassBubbles ----------

export type GlassBubblesProps = BubblesOptions &
  Omit<HTMLAttributes<HTMLElement>, keyof BubblesOptions> & {
    as?: string;
    children?: ReactNode;
  };

const BUBBLE_KEYS = ['palette', 'count', 'speed', 'parallax', 'size', 'seed'] as const;

/**
 * An element with an animated bokeh-bubble background behind its children.
 *
 * @example
 * <GlassBubbles palette="ios7" className="hero"><Glass preset="liquid">Hi</Glass></GlassBubbles>
 */
export const GlassBubbles = forwardRef<BubblesInstance, GlassBubblesProps>(function GlassBubbles(
  { as = 'div', className, children, ...rest },
  ref,
) {
  const options: Record<string, unknown> = {};
  const dom: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(rest)) ((BUBBLE_KEYS as readonly string[]).includes(k) ? options : dom)[k] = v;
  const el = useRef<HTMLElement>(null);
  const instance = useRef<BubblesInstance | null>(null);
  const latest = useRef(options as BubblesOptions);
  latest.current = options as BubblesOptions;
  const key = JSON.stringify(options);

  useIsomorphicLayoutEffect(() => {
    if (!el.current) return;
    instance.current = glassBubbles(el.current, latest.current);
    return () => {
      instance.current?.destroy();
      instance.current = null;
    };
  }, []);

  useIsomorphicLayoutEffect(() => {
    instance.current?.update(latest.current);
  }, [key]);

  useImperativeHandle(ref, () => instance.current as BubblesInstance, []);

  // React owns className, so keep the class glassBubbles adds.
  const classes = [className, 'wgfx-bubbles'].filter(Boolean).join(' ');
  return createElement(as, { ...dom, ref: el, className: classes }, children);
});
