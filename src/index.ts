export { glass, glassAll, configure } from './core/glass.js';
export type { GlassConfig, GlassTarget } from './core/glass.js';
export { PRESETS } from './core/presets.js';
export { support } from './core/support.js';
export { glassSelect } from './core/select.js';
export { glassExpand } from './core/expand.js';
export { glassBubbles, createBubbles, BUBBLE_PALETTES } from './core/bubbles.js';
export type { Bubble, BubblePalette, BubblesInstance, BubblesOptions, SnapshotOptions } from './core/bubbles.js';
export type { GlassExpandInstance, GlassExpandOptions } from './core/expand.js';
export type { GlassSelectInstance, GlassSelectOptions } from './core/select.js';
export { injectStyles, stylesheet } from './core/styles.js';
export type { AnimateOptions, GlassInstance, GlassOptions, GlassPreset, Length, LiquidOptions, SpringOptions } from './core/types.js';

export const version = '0.5.0';
