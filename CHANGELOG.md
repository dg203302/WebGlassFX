# Changelog

All notable changes to WebGlassFX. The project follows [Semantic Versioning](https://semver.org/); while it is
below 1.0, minor versions may include breaking changes.

## 0.5.0

First public release.

- Public demo and playground, deployed to GitHub Pages.
- Distributed from GitHub, no npm account needed: the package tarball is attached to each GitHub Release, and the
  browser builds are served from GitHub Pages under `/lib`.
- New single-file ES module build for browsers: `webglassfx.module.js`.
- CI runs typecheck, tests and both builds on Node 22 and 24. Publishing to the npm registry is optional
  (runs only when an `NPM_TOKEN` secret is configured).

## 0.4.0

- `<wgfx-glass>` Web Component (`webglassfx/element`): every option as an attribute, live updates.
- React wrapper (`webglassfx/react`): `<Glass>`, `useGlass()`; server-renders frosted glass before hydration.
- Glass menus: `glassSelect()` and `<wgfx-select>` — animated panel, sliding active pill, WAI-ARIA combobox with
  full keyboard support; the native `<select>` stays in the form.
- Expandable cards: `glassExpand()`, `<wgfx-expand>`, `<GlassExpand>` — a card that grows into a modal panel from,
  and tilted towards, the point that was clicked; any content inside.
- Bubble background: `glassBubbles()`, `<wgfx-bubbles>`, `<GlassBubbles>` — iOS 7–style bokeh with depth and parallax,
  palettes or custom colours, `snapshot()` to export a wallpaper.
- One-file CDN build that registers all custom elements.

## 0.3.0

- Animations driven by springs on a single shared animation loop: pointer highlight, 3D tilt, jelly press,
  magnifying lens, ripple, `enter()` / `exit()`, `morph()`.
- Respects `prefers-reduced-motion`.

## 0.2.0

- Liquid glass: real refraction via SVG displacement inside `backdrop-filter`, with chromatic aberration.
  Chromium only; falls back to frosted glass elsewhere and with reduced transparency.

## 0.1.0

- Frosted glass: CSS classes and custom properties, presets (`light`, `dark`, `frosted`, `clear`),
  `glass()` / `update()` / `destroy()`, automatic stylesheet injection, fallbacks for missing `backdrop-filter`,
  reduced transparency and forced colours.
