export const isBrowser = typeof window !== 'undefined' && typeof document !== 'undefined';

function cssSupports(property: string, value: string): boolean {
  return isBrowser && typeof CSS !== 'undefined' && typeof CSS.supports === 'function'
    ? CSS.supports(property, value)
    : false;
}

function matches(query: string): boolean {
  return isBrowser && typeof window.matchMedia === 'function' && window.matchMedia(query).matches;
}

type UAData = { brands?: { brand: string }[] };

/** Feature detection. Every check is SSR-safe and returns false on the server. */
export const support = {
  /** Native backdrop blur (any engine, prefixed or not). */
  backdropFilter(): boolean {
    return cssSupports('backdrop-filter', 'blur(1px)') || cssSupports('-webkit-backdrop-filter', 'blur(1px)');
  },
  /**
   * SVG filters inside backdrop-filter, needed for liquid-glass refraction (v0.2).
   * Only Chromium renders this today; other engines accept the syntax but ignore it,
   * so the engine is checked as well as the syntax.
   */
  backdropSvgFilter(): boolean {
    if (!cssSupports('backdrop-filter', 'url(#a)')) return false;
    const brands = (navigator as Navigator & { userAgentData?: UAData }).userAgentData?.brands;
    return !!brands?.some((b) => /Chromium/i.test(b.brand));
  },
  prefersReducedTransparency(): boolean {
    return matches('(prefers-reduced-transparency: reduce)');
  },
  prefersReducedMotion(): boolean {
    return matches('(prefers-reduced-motion: reduce)');
  },
};
