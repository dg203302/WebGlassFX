import type { GlassPreset } from './types.js';

export const PRESETS: readonly GlassPreset[] = ['light', 'dark', 'frosted', 'clear', 'liquid'];

export const BASE_CLASS = 'wgfx';
export const presetClass = (preset: GlassPreset): string => `${BASE_CLASS}--${preset}`;

export function isPreset(value: unknown): value is GlassPreset {
  return typeof value === 'string' && (PRESETS as readonly string[]).includes(value);
}
