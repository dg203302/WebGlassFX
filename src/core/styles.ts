import css from '../css/webglassfx.css?raw';
import { isBrowser } from './support.js';

const STYLE_ID = 'webglassfx-styles';

/** The full WebGlassFX stylesheet as a string (useful for SSR or shadow roots). */
export const stylesheet: string = css;

/**
 * Adds the WebGlassFX stylesheet to the document once. Skipped when it is
 * already present, e.g. loaded with <link> or imported by a bundler.
 */
export function injectStyles(doc: Document | undefined = isBrowser ? document : undefined): void {
  if (!doc || doc.getElementById(STYLE_ID) || isStylesheetLoaded(doc)) return;
  const style = doc.createElement('style');
  style.id = STYLE_ID;
  style.textContent = css;
  doc.head.appendChild(style);
}

function isStylesheetLoaded(doc: Document): boolean {
  for (const sheet of Array.from(doc.styleSheets)) {
    try {
      for (const rule of Array.from(sheet.cssRules)) {
        // Match the base rule exactly: user rules such as ".wgfx--frosted h2" must not count.
        if ((rule as CSSStyleRule).selectorText === ':where(.wgfx)') return true;
      }
    } catch {
      // Cross-origin stylesheets throw on cssRules; skip them.
    }
  }
  return false;
}
