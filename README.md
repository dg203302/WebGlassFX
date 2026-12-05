# WebGlassFX

Glass effects for the web: frosted glass, liquid glass with real refraction, springy liquid animations,
glass menus, expandable cards, an iOS 7–style bubble background, a Web Component and a React wrapper.
Pure CSS classes, a small JS core (~17 KB minified + gzip for the all-in-one browser file, CSS included), no dependencies, and graceful fallbacks everywhere.

**[Live demo & playground →](https://dg203302.github.io/WebGlassFX/)**

> Status: **v0.5.** The API may still change before 1.0. See the [changelog](CHANGELOG.md).

## Install

WebGlassFX is distributed from GitHub; you don't need an npm account to use it.

**With npm** (or pnpm / yarn), straight from the GitHub release:

```bash
npm install https://github.com/dg203302/WebGlassFX/releases/download/v0.5.0/webglassfx-0.5.0.tgz
```

Then import it as `webglassfx` as usual. Pick a newer version from the
[releases page](https://github.com/dg203302/WebGlassFX/releases).

**In the browser, no build step** — served from GitHub Pages:

```html
<link rel="stylesheet" href="https://dg203302.github.io/WebGlassFX/lib/webglassfx.css" />
<script src="https://dg203302.github.io/WebGlassFX/lib/webglassfx.global.js"></script>
<!-- exposes window.WebGlassFX and registers every custom element -->
```

or as an ES module:

```html
<script type="module">
  import { glass } from 'https://dg203302.github.io/WebGlassFX/lib/webglassfx.module.js';
  glass('#card', { preset: 'liquid', animate: true });
</script>
```

`/lib` always holds the latest version. To pin one, download the files attached to its
[release](https://github.com/dg203302/WebGlassFX/releases) and host them yourself.

| Import | What you get |
|---|---|
| `webglassfx` | `glass()`, `glassAll()`, `glassSelect()`, `glassExpand()`, `glassBubbles()`, `support`, … |
| `webglassfx/element` | Registers `<wgfx-glass>`, `<wgfx-select>`, `<wgfx-expand>` and `<wgfx-bubbles>` |
| `webglassfx/react` | `<Glass>`, `<GlassExpand>`, `<GlassBubbles>` and `useGlass()` (React 18+) |
| `webglassfx/css` | The stylesheet, for SSR or when you'd rather not inject it |

## Use it with CSS only

```html
<div class="wgfx wgfx--frosted">…</div>
```

Presets: `wgfx--light`, `wgfx--dark`, `wgfx--frosted`, `wgfx--clear`, `wgfx--liquid`.
With CSS only, `wgfx--liquid` is a bright-rimmed frosted glass; the refraction itself needs the JS core (below).

Tune anything with custom properties, on the element or on any ancestor:

```css
:root { --wgfx-blur: 12px; }
.sidebar { --wgfx-tint: rgb(20 20 40 / .4); --wgfx-radius: 0; }
```

| Property | Default | What it does |
|---|---|---|
| `--wgfx-blur` | `16px` | Backdrop blur |
| `--wgfx-saturate` | `160%` | Backdrop saturation |
| `--wgfx-tint` | `rgb(255 255 255 / .14)` | Fill over the blurred backdrop |
| `--wgfx-fallback` | `rgb(255 255 255 / .72)` | Solid fill when blur is unavailable or transparency is reduced |
| `--wgfx-border` | `rgb(255 255 255 / .28)` | Rim colour |
| `--wgfx-border-width` | `1px` | Rim width |
| `--wgfx-highlight` | `rgb(255 255 255 / .55)` | Lit edge and inner top highlight |
| `--wgfx-light-angle` | `135deg` | Where the light comes from |
| `--wgfx-radius` | `20px` | Corner radius |
| `--wgfx-shadow` | soft drop shadow | Any `box-shadow` |
| `--wgfx-noise` | `0` | Grain, 0–1 |

## Use it from JavaScript

```js
import { glass } from 'webglassfx';

const panel = glass('#card', { preset: 'frosted', blur: 24, noise: 0.1 });
panel.update({ tint: 'rgb(255 255 255 / .3)' });
panel.destroy(); // removes only what WebGlassFX added
```

The stylesheet is injected automatically the first time you call `glass()`, unless it is already on the page.
If you ship the CSS yourself (for example `import 'webglassfx/css'`), you can turn that off with `configure({ injectStyles: false })`.

| API | Description |
|---|---|
| `glass(target, options?)` | `target` is an element or a selector. Returns `{ element, update, destroy }`. |
| `glassAll(selectorOrList, options?)` | Same, for many elements. Returns an array of instances. |
| `configure({ injectStyles })` | Global settings. |
| `injectStyles(doc?)` / `stylesheet` | Add the CSS yourself, or get it as a string (SSR, shadow DOM). |
| `support.*` | `backdropFilter()`, `backdropSvgFilter()`, `prefersReducedTransparency()`, `prefersReducedMotion()`. All SSR-safe. |
| `instance.liquid` | `true` while refraction is rendering, `false` if it fell back to frosted. |
| `instance.enter()` / `exit()` / `morph(change)` | Animations; see [Animations](#animations). All return promises. |

Options: `preset`, `blur`, `saturate`, `tint`, `fallback`, `border`, `borderWidth`, `highlight`, `lightAngle`, `radius`, `shadow`, `noise`, `liquid`, `animate`.
Numbers become `px` (or `%` for `saturate`, `deg` for `lightAngle`). Pass `undefined` in `update()` to reset an option.

## Liquid glass (refraction)

```js
glass('#lens', { preset: 'liquid' });

// or add refraction to any look
glass('#card', { preset: 'dark', liquid: { refraction: 0.8, aberration: 0.3, bezel: 32 } });
```

| `liquid` option | Default | What it does |
|---|---|---|
| `refraction` | `0.6` | How strongly the rim bends the backdrop, 0–1 |
| `bezel` | 18% of the shorter side (12–48px) | Width of the refracting rim |
| `aberration` | `0.25` | Colour fringing at the rim, 0–1 (0 is cheaper) |
| `blur` | `1px` | Blur under the refraction |

How it works: WebGlassFX generates a lens-shaped displacement map for each element's size and corner radius, and
plugs it into `backdrop-filter` as an SVG filter (`feDisplacementMap`, one pass per RGB channel when `aberration` > 0).
The map is regenerated when the element is resized.

**Browser support:** SVG filters inside `backdrop-filter` only render in Chromium browsers (Chrome, Edge, Opera, Brave…).
Everywhere else, and when the user prefers reduced transparency, the element simply stays frosted glass.
`instance.liquid` tells you which one is showing; `support.backdropSvgFilter()` tells you up front.

**Cost:** each liquid element is one SVG filter that the browser re-runs whenever the content behind it changes.
Prefer a few liquid accents (buttons, toolbars, a lens) over a page full of them.

## Animations

```js
// everything that applies: highlight, tilt, press, and (liquid) lens + ripple
glass('#button', { preset: 'liquid', animate: true });

// or pick effects
glass('#card', { preset: 'frosted', animate: { highlight: true, tilt: 8, press: 0.04 } });
```

| `animate` option | Browsers | What it does |
|---|---|---|
| `highlight` | all | A soft light follows the pointer and the rim light turns towards it |
| `tilt` | all | 3D tilt towards the pointer. `true` = 6°, or the max angle |
| `press` | all | Jelly squish on press that wobbles back. `true` = 0.06, or the amount |
| `lens` | liquid | A magnifying lens follows the pointer |
| `ripple` | liquid | A refraction wave from the touch point. Elsewhere: a flash of light |
| `enter` | all | Play `enter()` as soon as the element becomes glass |
| `spring` | all | `{ stiffness, damping, mass }` for the pointer-following effects |

Instance methods, available with or without `animate`:

```js
const toast = glass('#toast', { preset: 'frosted' });
await toast.enter();             // fade + grow in; liquid refraction materialises
await toast.exit();              // and out; remove the element afterwards if you like

const panel = glass('#panel', { preset: 'liquid' });
await panel.morph(() => panel.element.classList.toggle('open')); // springs to the new size
```

How it works: every effect is a spring (`stiffness`/`damping`), and all animated elements share a
single `requestAnimationFrame` loop that stops as soon as everything is at rest, so idle pages cost nothing.
Springs write CSS custom properties (`--wgfx-rx`, `--wgfx-sx`, `--wgfx-glow`…) that the stylesheet turns into
`transform`, `scale`, `opacity` and a light gradient. Lens and ripple are extra layers in the liquid SVG filter whose
position, size and strength change per frame; no displacement map is regenerated while animating. During `morph()`
the liquid map is stretched and only rebuilt once the size settles.

Notes:

- Animated elements use `transform`, `scale`, `opacity` and `background-image`. Rules of yours that set those
  (including `all: unset`) win over WebGlassFX and switch the matching effect off.
- `morph()` animates `width`/`height` directly, so the layout around the element moves with it. Use it for a few
  panels, not long lists.
- Refraction in Chromium samples the nearest pixel, so text seen through strong refraction or the lens has slightly
  stepped edges. That is a limit of SVG displacement filters.

## Web Component

```js
import 'webglassfx/element';
```

```html
<wgfx-glass preset="liquid" refraction="0.8" animate>Hello</wgfx-glass>
<wgfx-glass preset="frosted" blur="24" radius="1rem" animate="tilt press">…</wgfx-glass>
```

Every option is an attribute in kebab-case (`light-angle`, `border-width`…). Numbers become px where it makes sense.

- `liquid` turns refraction on; `refraction`, `aberration`, `bezel`, `liquid-blur` tune it (and turn it on).
- `animate` alone turns on everything; `animate="tilt press"` picks effects; `tilt="8"` / `press="0.04"` set amounts.
- Attributes update live; removing one restores the default. `el.options = { … }` sets options from JS.
- `el.enter()`, `el.exit()`, `el.morph(fn)` and `el.liquid` work like on a `glass()` instance.

Works in any framework that renders HTML (Vue, Svelte, Angular, Astro…). `defineGlassElement('my-tag')` registers it
under another name.

## React

```jsx
import { Glass, useGlass } from 'webglassfx/react';

<Glass preset="liquid" animate className="card">Hello</Glass>
<Glass as="button" preset="dark" animate={{ press: true }} onClick={save}>Save</Glass>

// or on your own element
const ref = useRef(null);
useGlass(ref, { preset: 'frosted', blur: 20 });
```

- Glass options are props; everything else goes to the element. `as` picks the tag (default `div`).
- A `ref` on `<Glass>` gives `{ element, liquid, enter(), exit(), morph() }`.
- It renders the `wgfx` classes itself, so server-rendered HTML is already frosted before hydration (import
  `webglassfx/css` on the server). Refraction and animations start once it mounts.

## Glass menus

```js
import { glassSelect } from 'webglassfx';

glassSelect('#size');                                    // dark glass
glassSelect('#flavor', { popup: { preset: 'liquid' } }); // any glass options for popup and button
```

```html
<!-- or, with webglassfx/element -->
<wgfx-select preset="liquid"><select name="size">…</select></wgfx-select>
```

Upgrades an existing `<select>` (not `multiple`): an animated glass panel, a pill that springs to the active option,
option groups and disabled options. The real `<select>` stays in the form, so `value`, `change`/`input` listeners,
`form.reset()` and validation keep working; changes to its options are picked up automatically.

Keyboard and screen readers follow the WAI-ARIA select-only combobox pattern: arrows, Home/End, Page Up/Down,
Enter/Space, Escape, Tab, Alt+↑ and type-ahead. The button gets the select's label.

## Expandable cards

A card that grows into a panel when touched, like an alert or a sheet: it springs from the card's exact position and
size, growing out of and tilting from the exact point that was clicked, then wobbles into place. Put anything inside, including other glass components.

```js
import { glassExpand } from 'webglassfx';

const details = glassExpand('#wifi-card', {
  content: '#wifi-details',          // an element (moved into the panel) or a <template> (cloned)
  glass: { preset: 'liquid' },       // panel glass; default dark
  tilt: 18,                          // max degrees; 0 = none
});
await details.open();  await details.close();
```

```html
<!-- with webglassfx/element -->
<wgfx-expand preset="frosted" animate="highlight press" panel-preset="liquid">
  <h3>Wi-Fi</h3>
  <div slot="content">…lists, menus, sliders, buttons…</div>
</wgfx-expand>
```

```jsx
// React: content is rendered through a portal, so state and events work as usual
<GlassExpand preset="frosted" animate={{ press: true }} content={<WifiSettings />} onOpenChange={setOpen}>
  <h3>Wi-Fi</h3>
</GlassExpand>
```

- The panel is a modal `<dialog>`: focus moves inside and is trapped, the page behind is inert and doesn't scroll.
- Escape, clicking outside, the × button or any element with `data-wgfx-close` closes it; focus returns to the card.
- The card becomes keyboard-accessible (`role="button"`, Enter/Space) unless it already is a button or link.
- It's labelled by the first heading in the content (or `label`). `wgfx-open` / `wgfx-close` events fire on the card.
- Size: `--wgfx-expand-width` (default 560px), `--wgfx-expand-padding`; backdrop: `--wgfx-expand-backdrop`,
  `--wgfx-expand-backdrop-blur`.
- With reduced motion it opens and closes without the animation.

## Accessibility and fallbacks

- No `backdrop-filter` support: the panel uses the solid `--wgfx-fallback` colour.
- `prefers-reduced-transparency: reduce`: blur is turned off and the fallback colour is used.
- `forced-colors` (Windows High Contrast): system colours and a visible border.
- `prefers-reduced-motion: reduce`: pointer effects are off, and `enter()`, `exit()` and `morph()` jump straight
  to their end state (the promises still resolve).
- Check text contrast against the busiest part of your background; glass lowers contrast.

## Bubble background

An animated bokeh background in the spirit of the iOS 7 wallpaper: soft bubbles drifting at different depths, near
ones bigger and crisper, all shifting with the pointer or the phone's tilt. Glass on top of it looks its best.

```js
import { glassBubbles } from 'webglassfx';

const bg = glassBubbles('#hero', { palette: 'ios7' });

bg.update({ speed: 0.5, parallax: 1.5 });                       // live edits
bg.update({ palette: { background: ['#0a1838', '#2b0f4c'], colors: ['#2fd3ff', '#ff6fb5'] } });

const png = bg.snapshot({ width: 2560, height: 1440 });          // export a wallpaper (data URL)
```

```html
<wgfx-bubbles palette="ocean" count="30">…</wgfx-bubbles>
<wgfx-bubbles colors="#ff6fb5,#2fd3ff" background="#0a1838,#2b0f4c" seed="7">…</wgfx-bubbles>
```

```jsx
<GlassBubbles palette="aurora" className="hero"><Glass preset="liquid">Hello</Glass></GlassBubbles>
```

| Option | Default | What it does |
|---|---|---|
| `palette` | `'ios7'` | `ios7`, `sunset`, `ocean`, `aurora`, `light`, or `{ background: [top, bottom], colors: [...], light? }` |
| `count` | by area (16–40) | Number of bubbles |
| `size` | `1` | Bubble size multiplier |
| `speed` | `1` | Drift speed; `0` = still |
| `parallax` | `1` | Pointer / tilt shift, 0–2; `0` = off |
| `seed` | random | Same seed, same layout — `bg.options.seed` tells you the one in use, so exports are reproducible |

The canvas is inserted as the element's first child, behind its content, at a modest resolution (the bubbles are
soft, so it looks the same and costs far less). It pauses while off-screen and draws a still frame for users who
prefer reduced motion. Device tilt works where the browser exposes it without a permission prompt.

## Glass inside glass

In Chromium an element with `backdrop-filter` — or with `opacity` < 1, `filter`, `mask` or `clip-path` — becomes the
*backdrop root* for everything inside it. Glass nested in it only sees that container, not the page behind. Lay glass
side by side rather than nesting it, and fade glass elements themselves instead of their ancestors (moving an ancestor
with `transform`/`translate` is fine).

## Performance tips

`backdrop-filter` is expensive. Keep the number of large glass panels on screen low, and avoid animating `blur` or the panel size; animate `transform` and `opacity` instead.

## Roadmap

- **v0.1** Frosted glass, presets, JS core
- **v0.2** Liquid glass: refraction and chromatic aberration (Chromium), with automatic fallback to frosted
- **v0.3** Liquid animations
  - a: pointer-following highlight, tilt, press "squish" (all browsers)
  - b: lens, ripple, morphing, enter/exit (refraction in Chromium)
- **v0.4** `<wgfx-glass>` Web Component, React wrapper, glass menus (`glassSelect`, `<wgfx-select>`),
  expandable cards (`glassExpand`, `<wgfx-expand>`, `<GlassExpand>`), bubble background (`glassBubbles`,
  `<wgfx-bubbles>`, `<GlassBubbles>`)
- **v0.5** Public playground and npm release ← *here*

## Development

```bash
npm install
npm run dev        # demo: scroll story, bubble editor, playground and code export at http://localhost:5173
npm test           # unit tests (Vitest + happy-dom)
npm run typecheck
npm run build      # dist/: ESM, CJS, IIFE (CDN), .d.ts, webglassfx.css
```

## Releasing

1. Update `CHANGELOG.md` and bump the version: `npm version minor` (or `patch`).
2. Push the commit and the tag: `git push --follow-tags`.
3. Create a GitHub Release for the tag (`gh release create v0.5.0 --generate-notes`). The **Release** workflow
   checks the tag matches `package.json`, runs the tests, and attaches `webglassfx-<version>.tgz` plus the browser
   builds to the release.
4. Optional: to also publish to the npm registry, add an `NPM_TOKEN` repository secret (an npm account with 2FA is
   required); the same workflow then runs `npm publish --provenance`. Without the secret that step is skipped.

The demo and the `/lib` browser builds redeploy to GitHub Pages on every push to `main`.

## License

MIT
