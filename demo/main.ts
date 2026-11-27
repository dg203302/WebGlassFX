import {
  BUBBLE_PALETTES,
  glass,
  glassBubbles,
  glassExpand,
  glassSelect,
  injectStyles,
  support,
  type BubblePalette,
  type BubblesOptions,
  type GlassOptions,
  type GlassPreset,
} from 'webglassfx';
import { defineBubblesElement, defineExpandElement, defineGlassElement, defineSelectElement } from '../src/element';

// Register the custom elements explicitly: a bare side-effect import of a source file
// can be tree-shaken away by the production build.
defineGlassElement();
defineSelectElement();
defineExpandElement();
defineBubblesElement();

// The preset cards use plain classes, so load the CSS before anything else.
injectStyles();

// Handy for experimenting from the browser console.
Object.assign(window, { WebGlassFX: { glass, glassBubbles, glassExpand, glassSelect, support } });

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
const reducedMotion = support.prefersReducedMotion();

// ---------- Nav + hero ----------

// ---------- Home button + tab bar ----------

glass('#home-btn', { preset: 'dark', radius: 999, animate: { highlight: true, press: 0.08 } });
glass('#tabbar', { preset: 'liquid', radius: 999, tint: 'rgb(12 14 24 / 0.38)', liquid: { aberration: 0.2 }, animate: { highlight: true } });
{
  const links = Array.from(document.querySelectorAll<HTMLAnchorElement>('#tabbar a'));
  const pill = $('#tabbar-pill');
  const targets = links.map((a) => ({ link: a, section: $(a.getAttribute('href')!) }));
  // "Effects" starts at the first story card, not at the top of <main>.
  targets[0].section = document.querySelector<HTMLElement>('.story')!;
  let current: HTMLAnchorElement | null = null;

  const setActive = (link: HTMLAnchorElement | null) => {
    if (link === current) return;
    current = link;
    for (const a of links) {
      a.classList.toggle('is-active', a === link);
      if (a === link) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    }
    pill.style.opacity = link ? '1' : '0';
    if (link) {
      pill.style.translate = `${link.offsetLeft}px 0`;
      pill.style.width = `${link.offsetWidth}px`;
    }
  };

  let queued = false;
  const spy = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      const line = innerHeight * 0.4;
      let active: HTMLAnchorElement | null = null;
      for (const t of targets) if (t.section.getBoundingClientRect().top <= line) active = t.link;
      setActive(active);
    });
  };
  addEventListener('scroll', spy, { passive: true });
  addEventListener('resize', () => {
    const link = current;
    current = null;
    setActive(link);
  });
  spy();
}
const hero = glass('#hero-card', {
  preset: 'liquid',
  radius: 40,
  liquid: { refraction: 0.7, aberration: 0.3 },
  animate: { highlight: true, lens: true, ripple: true },
});
if (!reducedMotion) void hero.enter();

// The hero drifts up and fades as you scroll into the page.
if (!reducedMotion) {
  let ticking = false;
  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      const p = Math.min(1, window.scrollY / (window.innerHeight * 0.9));
      hero.element.style.translate = `0 ${p * -60}px`;
      hero.element.style.opacity = String(1 - p * 0.85);
    });
  };
  addEventListener('scroll', onScroll, { passive: true });
}

// ---------- Story cards ----------

for (const text of document.querySelectorAll<HTMLElement>('.story-text')) {
  text.classList.add('fade');
  glass(text, { preset: 'dark', radius: 28, animate: { highlight: true } });
}
for (const mini of document.querySelectorAll<HTMLElement>('.mini')) mini.classList.add('fade');

// Cards slide in as they enter the viewport (once).
const revealer = new IntersectionObserver(
  (entries) => {
    for (const e of entries) {
      if (e.isIntersecting) {
        e.target.classList.add('in');
        revealer.unobserve(e.target);
      }
    }
  },
  { rootMargin: '0px 0px -12% 0px', threshold: 0.12 },
);
for (const card of document.querySelectorAll('.reveal')) revealer.observe(card);

// 02 · draggable liquid lens
const lens = glass('#lens', {
  preset: 'liquid',
  radius: 60,
  liquid: { refraction: 0.8, aberration: 0.35 },
  animate: { highlight: true, press: true, ripple: true },
});
{
  const el = lens.element;
  const stage = $('#stage');
  let start: { x: number; y: number; left: number; top: number } | null = null;
  el.addEventListener('pointerdown', (e) => {
    el.setPointerCapture(e.pointerId);
    start = { x: e.clientX, y: e.clientY, left: el.offsetLeft, top: el.offsetTop };
  });
  el.addEventListener('pointermove', (e) => {
    if (!start) return;
    el.style.left = `${Math.min(stage.clientWidth - el.offsetWidth, Math.max(0, start.left + e.clientX - start.x))}px`;
    el.style.top = `${Math.min(stage.clientHeight - el.offsetHeight, Math.max(0, start.top + e.clientY - start.y))}px`;
  });
  const end = () => (start = null);
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
}

// 03 · pointer motion
glass('#tilt-card', { preset: 'frosted', radius: 26, animate: { highlight: true, tilt: 10 } });
glass('#jelly-btn', { preset: 'light', radius: 26, animate: { press: true, highlight: true } });

// 04 · lens + ripple
glass('#liquid-btn', { preset: 'liquid', radius: 40, liquid: { aberration: 0.3 }, animate: true });

// 05 · morph + enter/exit
const morph = glass('#morph', { preset: 'liquid', radius: 30, animate: { highlight: true, press: 0.03 } });
morph.element.addEventListener('click', () => void morph.morph(() => morph.element.classList.toggle('open')));

const toastEl = $('#toast');
const toast = glass(toastEl, { preset: 'frosted', radius: 16 });
const toggle = $('#toast-toggle');
glass(toggle, { preset: 'dark', radius: 14, animate: { press: true, highlight: true } });
toggle.addEventListener('click', async () => {
  if (toastEl.hidden) {
    toastEl.hidden = false;
    toggle.textContent = 'Hide toast';
    await toast.enter();
  } else {
    toggle.textContent = 'Show toast';
    await toast.exit();
    toastEl.hidden = true;
  }
});

// 06 · glass menus
glassSelect('#flavor', { popup: { preset: 'liquid', liquid: { aberration: 0.2 } }, button: { preset: 'frosted' } });
glassSelect('#size', { button: { preset: 'frosted' } });

// 08 · expandable cards
// The Wi-Fi card is a declarative <wgfx-expand>; its menu lives inside the panel.
glassSelect('#wifi-security', { popup: { preset: 'dark' } });

glass('#music-card', { preset: 'dark', radius: 26, animate: { highlight: true, press: true } });
glassExpand('#music-card', { content: '#music-sheet', glass: { preset: 'frosted', radius: 32, noise: 0.08 }, tilt: 22 });
const play = $<HTMLButtonElement>('#play');
play.addEventListener('click', () => {
  const playing = play.textContent === '⏸';
  play.textContent = playing ? '▶' : '⏸';
  play.setAttribute('aria-label', playing ? 'Play' : 'Pause');
});

glass('#alert-card', { preset: 'light', radius: 26, animate: { highlight: true, press: true } });
const alertBox = glassExpand('#alert-card', { content: '#alert-sheet', glass: { preset: 'dark', radius: 26 }, tilt: 16, closeButton: false });
alertBox.panel.style.setProperty('--wgfx-expand-width', '340px');

// 09 · bubbles background: live editor + export
const bubbleForm = $<HTMLFormElement>('#bubble-editor');
const stage = $('#bubble-stage');
const bubbles = glassBubbles(stage, { palette: 'ios7', seed: 2013 });
glass('#bubble-widget', { preset: 'clear', radius: 24, animate: { highlight: true, tilt: 6 } });
glass('#bubble-dock', { preset: 'liquid', radius: 28, liquid: { aberration: 0.25 }, animate: { highlight: true, lens: true } });
glass(bubbleForm, { preset: 'dark', radius: 24 });
const paletteSelect = bubbleForm.elements.namedItem('palette') as HTMLSelectElement;
glassSelect(paletteSelect);

type CustomPalette = { background: [string, string]; colors: string[]; light?: boolean };
let custom: CustomPalette = structuredClone(BUBBLE_PALETTES.ios7);

const isLight = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 150;
};

function swatches(): void {
  const make = (value: string, label: string, onInput: (v: string) => void) => {
    const input = document.createElement('input');
    input.type = 'color';
    input.value = value;
    input.setAttribute('aria-label', label);
    input.addEventListener('input', () => onInput(input.value));
    return input;
  };
  $('#bubble-colors').replaceChildren(
    ...custom.colors.map((c, i) => make(c, `Bubble colour ${i + 1}`, (v) => { custom.colors[i] = v; toCustom(); })),
  );
  $('#bubble-bg').replaceChildren(
    ...custom.background.map((c, i) => make(c, i ? 'Background bottom' : 'Background top', (v) => { custom.background[i] = v; toCustom(); })),
  );
}

/** Editing any colour switches to a custom palette based on the current one. */
function toCustom(): void {
  custom.light = isLight(custom.background[0]);
  if (paletteSelect.value !== 'custom') {
    paletteSelect.value = 'custom';
    paletteSelect.dispatchEvent(new Event('change')); // updates the glass menu's label
  }
  applyBubbles();
}

function bubbleSettings(): BubblesOptions {
  const num = (k: string) => Number((bubbleForm.elements.namedItem(k) as HTMLInputElement).value);
  const name = paletteSelect.value;
  return {
    palette: name === 'custom' ? structuredClone(custom) : (name as BubblePalette),
    count: num('count'),
    size: num('size') / 100,
    speed: num('speed') / 100,
    parallax: num('parallax') / 100,
  };
}

function applyBubbles(): void {
  const o = bubbleSettings();
  bubbles.update(o);
  const out = (n: string, t: string) => ((bubbleForm.elements.namedItem(n) as HTMLOutputElement).value = t);
  out('countOut', String(o.count));
  out('sizeOut', `${o.size}×`);
  out('speedOut', `${o.speed}×`);
  out('parallaxOut', `${o.parallax}×`);
  const light = typeof o.palette === 'object' ? !!o.palette.light : o.palette === 'light';
  stage.classList.toggle('is-light', light);
  renderBubbleCode();
}

bubbleForm.addEventListener('input', (e) => {
  if (e.target === paletteSelect && paletteSelect.value !== 'custom') {
    custom = structuredClone(BUBBLE_PALETTES[paletteSelect.value as BubblePalette]);
    swatches();
  }
  applyBubbles();
});
$('#shuffle').addEventListener('click', () => {
  bubbles.update({ seed: Math.floor(Math.random() * 100000) });
  renderBubbleCode();
});
glass('#shuffle', { preset: 'clear', radius: 14, animate: { press: true, highlight: true } });

// Code export for the background.
type BTab = 'js' | 'element' | 'react' | 'cdn';
let btab: BTab = 'js';
const bubbleCode = $('#bubble-code');

function bubbleExport() {
  const o = bubbles.options;
  const extra: Record<string, number> = {};
  if (o.count !== undefined) extra.count = o.count;
  if (o.size !== undefined && o.size !== 1) extra.size = o.size;
  if (o.speed !== undefined && o.speed !== 1) extra.speed = o.speed;
  if (o.parallax !== undefined && o.parallax !== 1) extra.parallax = o.parallax;
  if (o.seed !== undefined) extra.seed = o.seed;
  return { palette: o.palette ?? 'ios7', extra };
}

const BUBBLE_SNIPPETS: Record<BTab, () => string> = {
  js() {
    const { palette, extra } = bubbleExport();
    const pal = typeof palette === 'string'
      ? `'${palette}'`
      : `{\n    background: ['${palette.background.join("', '")}'],\n    colors: ['${palette.colors.join("', '")}'],${palette.light ? '\n    light: true,' : ''}\n  }`;
    const rest = Object.entries(extra).map(([k, v]) => `\n  ${k}: ${v},`).join('');
    return `import { glassBubbles } from 'webglassfx';\n\nconst bg = glassBubbles('#hero', {\n  palette: ${pal},${rest}\n});\n\n// Save it as a wallpaper:\n// const png = bg.snapshot({ width: 2560, height: 1440 });`;
  },
  element() {
    const { palette, extra } = bubbleExport();
    const attrs = typeof palette === 'string'
      ? [`palette="${palette}"`]
      : [`colors="${palette.colors.join(',')}"`, `background="${palette.background.join(',')}"`, ...(palette.light ? ['light'] : [])];
    attrs.push(...Object.entries(extra).map(([k, v]) => `${k}="${v}"`));
    return `<script type="module">\n  import 'webglassfx/element';\n</script>\n\n<wgfx-bubbles\n  ${attrs.join('\n  ')}\n>\n  Your content, e.g. <wgfx-glass preset="liquid">…</wgfx-glass>\n</wgfx-bubbles>`;
  },
  react() {
    const { palette, extra } = bubbleExport();
    const pal = typeof palette === 'string'
      ? `palette="${palette}"`
      : `palette={{\n        background: ['${palette.background.join("', '")}'],\n        colors: ['${palette.colors.join("', '")}'],${palette.light ? '\n        light: true,' : ''}\n      }}`;
    const props = [pal, ...Object.entries(extra).map(([k, v]) => `${k}={${v}}`)];
    return `import { Glass, GlassBubbles } from 'webglassfx/react';\n\nexport function Hero() {\n  return (\n    <GlassBubbles\n      ${props.join('\n      ')}\n    >\n      <Glass preset="liquid" animate>Hello</Glass>\n    </GlassBubbles>\n  );\n}`;
  },
  cdn() {
    const element = BUBBLE_SNIPPETS.element().split('\n\n').slice(1).join('\n\n');
    return `<script src="https://cdn.jsdelivr.net/npm/webglassfx/dist/webglassfx.global.js"></script>\n\n${element}`;
  },
};

function renderBubbleCode(): void {
  bubbleCode.textContent = BUBBLE_SNIPPETS[btab]();
}

const btabs = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-btab]'));
for (const t of btabs) {
  glass(t, { preset: 'dark', radius: 999, animate: { press: 0.05, highlight: true } });
  t.addEventListener('click', () => {
    btab = t.dataset.btab as BTab;
    for (const x of btabs) {
      x.setAttribute('aria-selected', String(x === t));
      x.tabIndex = x === t ? 0 : -1;
    }
    renderBubbleCode();
  });
  t.tabIndex = t.getAttribute('aria-selected') === 'true' ? 0 : -1;
  t.addEventListener('keydown', (e) => {
    const i = btabs.indexOf(t);
    const go = (j: number) => { e.preventDefault(); const n = btabs[(j + btabs.length) % btabs.length]; n.focus(); n.click(); };
    if (e.key === 'ArrowRight') go(i + 1);
    else if (e.key === 'ArrowLeft') go(i - 1);
  });
}
glass('#bubble-code-panel', { preset: 'dark', radius: 22 });
const bubbleCopy = $<HTMLButtonElement>('#bubble-copy');
glass(bubbleCopy, { preset: 'clear', radius: 10, animate: { press: true } });
bubbleCopy.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(bubbleCode.textContent ?? '');
    bubbleCopy.textContent = 'Copied ✓';
  } catch {
    bubbleCopy.textContent = 'Could not copy';
  }
  setTimeout(() => (bubbleCopy.textContent = 'Copy'), 1600);
});

// PNG wallpaper export.
glassSelect('#png-size', { popup: { preset: 'dark' } });
const downloadBtn = $<HTMLButtonElement>('#download-png');
glass(downloadBtn, { preset: 'light', radius: 14, animate: { press: true, highlight: true } });
downloadBtn.addEventListener('click', () => {
  const choice = $<HTMLSelectElement>('#png-size').value;
  const [w, h] = choice === 'stage' ? [stage.offsetWidth * 2, stage.offsetHeight * 2] : choice.split('x').map(Number);
  const url = bubbles.snapshot({ width: w, height: h });
  if (!url) return;
  const a = document.createElement('a');
  a.href = url;
  a.download = `webglassfx-bubbles-${w}x${h}.png`;
  a.click();
});

swatches();
applyBubbles();

// ---------- Playground ----------

const form = $<HTMLFormElement>('#controls');
glass(form, { preset: 'dark', radius: 24 });
glassSelect(form.elements.namedItem('preset') as HTMLSelectElement);
const liquidControls = $<HTMLFieldSetElement>('#liquid-controls');
const status = $('#support');
const panel = glass('#preview', { radius: 32 });

function read(): GlassOptions {
  // Read controls directly: FormData skips controls inside a disabled fieldset.
  const value = (k: string) => (form.elements.namedItem(k) as HTMLInputElement | HTMLSelectElement).value;
  const num = (k: string) => Number(value(k));
  const preset = value('preset') as GlassPreset;
  return {
    preset,
    blur: num('blur'),
    saturate: num('saturate'),
    radius: num('radius'),
    lightAngle: num('lightAngle'),
    noise: num('noise') / 100,
    animate: (form.elements.namedItem('animate') as HTMLInputElement).checked,
    liquid:
      preset === 'liquid'
        ? { refraction: num('refraction') / 100, aberration: num('aberration') / 100, bezel: num('bezel') }
        : false,
  };
}

let current: GlassOptions = read();

function renderPlayground(): void {
  current = read();
  panel.update(current);
  liquidControls.disabled = current.preset !== 'liquid';

  const out = (name: string, text: string) => ((form.elements.namedItem(name) as HTMLOutputElement).value = text);
  const lq = typeof current.liquid === 'object' ? current.liquid : {};
  out('blurOut', `${current.blur}px`);
  out('saturateOut', `${current.saturate}%`);
  out('radiusOut', `${current.radius}px`);
  out('lightAngleOut', `${current.lightAngle}°`);
  out('noiseOut', String(current.noise));
  out('refractionOut', String(lq.refraction ?? '—'));
  out('aberrationOut', String(lq.aberration ?? '—'));
  out('bezelOut', lq.bezel ? `${lq.bezel}px` : '—');

  status.textContent =
    `backdrop-filter: ${support.backdropFilter() ? 'yes' : 'no (solid fallback)'} · ` +
    `refraction: ${support.backdropSvgFilter() ? 'yes' : 'no (stays frosted)'}` +
    (current.preset === 'liquid' ? ` · liquid active: ${panel.liquid ? 'yes' : 'no'}` : '');
  renderExport();
}

form.addEventListener('input', renderPlayground);

// ---------- Export ----------

type Tab = 'js' | 'element' | 'react' | 'css' | 'cdn';
let tab: Tab = 'js';

const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
const round = (n: number) => Math.round(n * 100) / 100;

/** Only the options that differ from the defaults, so snippets stay short. */
function exportable(o: GlassOptions) {
  const style: Record<string, number> = {};
  if (o.blur !== undefined) style.blur = o.blur as number;
  if (o.saturate !== undefined && o.saturate !== 160) style.saturate = o.saturate as number;
  if (o.radius !== undefined) style.radius = o.radius as number;
  if (o.lightAngle !== undefined && o.lightAngle !== 135) style.lightAngle = o.lightAngle;
  if (o.noise) style.noise = round(o.noise);
  const liquid = typeof o.liquid === 'object' ? Object.fromEntries(Object.entries(o.liquid).map(([k, v]) => [k, typeof v === 'number' ? round(v) : v])) : null;
  return { preset: o.preset, style, liquid, animate: o.animate === true };
}

const SNIPPETS: Record<Tab, (o: GlassOptions) => string> = {
  js(o) {
    const e = exportable(o);
    const opts: Record<string, unknown> = { preset: e.preset, ...e.style };
    if (e.liquid) opts.liquid = e.liquid;
    if (e.animate) opts.animate = true;
    const body = JSON.stringify(opts, null, 2).replace(/"([a-zA-Z]+)":/g, '$1:').replace(/"/g, "'");
    return `import { glass } from 'webglassfx';\n\nconst panel = glass('#panel', ${body});\n\n// later: panel.update({ ... }), panel.enter(), panel.destroy()`;
  },
  element(o) {
    const e = exportable(o);
    const attrs = [`preset="${e.preset}"`, ...Object.entries(e.style).map(([k, v]) => `${kebab(k)}="${v}"`)];
    if (e.liquid) for (const [k, v] of Object.entries(e.liquid)) attrs.push(`${k === 'blur' ? 'liquid-blur' : k}="${v}"`);
    if (e.animate) attrs.push('animate');
    return `<script type="module">\n  import 'webglassfx/element';\n</script>\n\n<wgfx-glass\n  ${attrs.join('\n  ')}\n>\n  Your content\n</wgfx-glass>`;
  },
  react(o) {
    const e = exportable(o);
    const props = [`preset="${e.preset}"`, ...Object.entries(e.style).map(([k, v]) => `${k}={${v}}`)];
    if (e.liquid) props.push(`liquid={${JSON.stringify(e.liquid).replace(/"([a-zA-Z]+)":/g, '$1: ').replace(/,/g, ', ')}}`);
    if (e.animate) props.push('animate');
    return `import { Glass } from 'webglassfx/react';\nimport 'webglassfx/css'; // for server rendering\n\nexport function Panel() {\n  return (\n    <Glass\n      ${props.join('\n      ')}\n    >\n      Your content\n    </Glass>\n  );\n}`;
  },
  css(o) {
    const e = exportable(o);
    const vars = Object.entries(e.style).map(([k, v]) => {
      const unit = k === 'saturate' ? '%' : k === 'lightAngle' ? 'deg' : k === 'noise' ? '' : 'px';
      return `  --wgfx-${kebab(k)}: ${v}${unit};`;
    });
    return `<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/webglassfx/dist/webglassfx.css" />\n\n<div class="wgfx wgfx--${e.preset} panel">Your content</div>\n\n<style>\n.panel {\n${vars.join('\n')}\n}\n</style>`;
  },
  cdn(o) {
    const element = SNIPPETS.element(o).split('\n\n').slice(1).join('\n\n');
    return `<!-- One file: core + all the elements; exposes window.WebGlassFX -->\n<script src="https://cdn.jsdelivr.net/npm/webglassfx/dist/webglassfx.global.js"></script>\n\n${element}`;
  },
};

const NOTES: Record<Tab, string> = {
  js: 'The CSS is injected automatically the first time you call glass().',
  element: 'Attributes update live; removing one restores its default.',
  react: 'Glass renders its classes on the server, so it is already frosted before hydration.',
  css: 'CSS alone gives you frosted glass; refraction and animations need the JS.',
  cdn: 'No build step: includes the core plus <wgfx-glass>, <wgfx-select>, <wgfx-expand> and <wgfx-bubbles>.',
};

const codeEl = $('#code');
const tabs = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-tab]'));
for (const t of tabs) glass(t, { preset: 'dark', radius: 999, animate: { press: 0.05, highlight: true } });
glass('#code-panel', { preset: 'dark', radius: 22 });
const copyBtn = $<HTMLButtonElement>('#copy');
glass(copyBtn, { preset: 'clear', radius: 10, animate: { press: true } });

function renderExport(): void {
  codeEl.textContent = SNIPPETS[tab](current);
  $('#export-note').textContent = NOTES[tab];
}

function selectTab(next: HTMLButtonElement, focus = false): void {
  tab = next.dataset.tab as Tab;
  for (const t of tabs) {
    const on = t === next;
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
  }
  if (focus) next.focus();
  renderExport();
}

for (const t of tabs) {
  t.addEventListener('click', () => selectTab(t));
  t.addEventListener('keydown', (e) => {
    const i = tabs.indexOf(t);
    const go = (j: number) => {
      e.preventDefault();
      selectTab(tabs[(j + tabs.length) % tabs.length], true);
    };
    if (e.key === 'ArrowRight') go(i + 1);
    else if (e.key === 'ArrowLeft') go(i - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(tabs.length - 1);
  });
}
selectTab(tabs[0]);

copyBtn.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(codeEl.textContent ?? '');
    copyBtn.textContent = 'Copied ✓';
  } catch {
    copyBtn.textContent = 'Could not copy';
  }
  setTimeout(() => (copyBtn.textContent = 'Copy'), 1600);
});

renderPlayground();
