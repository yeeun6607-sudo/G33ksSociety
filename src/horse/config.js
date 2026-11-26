export const SETTINGS_KEY = 'g33ks.horse.stretch.settings.v1';
export const DEFAULTS = {
  version: 1, work: 'horse', effect: 'directional-stretch',
  stretch: { length: 530, density: .72, speed: 1000, accumulation: .18, resetDuration: 2.5 },
  image: { sampleX: .998, threshold: 9, width: 1440, x: -100 },
  mosaic: { size: 76, spacing: 64, density: .18, graphic: true },
  fragment: { count: 180, split: 0, distance: 1, rotation: 30, duration: .34, order: 0, scale: 1, y: 0 },
  temporal: { max: 7, interval: .18, opacity: .34, duration: 1.8 },
  video: { start: 14, end: 17.2 },
  layers: { max: 10, opacity: .52, oldest: .13, offsetX: -72, offsetY: 0, x: 0, y: 0 },
  mask: { background: 'light', threshold: 24, feather: 12, inset: .032, preserveHighlights: true },
  audio: { volume: .65, enabled: true, hitEnabled: false },
  input: { keyboardTests: false, broadcast: true, autoReconnect: true, watchdog: true },
};
const bounds = {
  fragment: { count: [24, 600], split: [0, 1], distance: [.2, 1.3], rotation: [0, 90], duration: [.2, .45], order: [0, 2], scale: [.8, 1.15], y: [-120, 120] },
  temporal: { max: [1, 13], interval: [.06, .6], opacity: [.05, .7], duration: [.3, 5] },
  mosaic: { size: [12, 160], spacing: [12, 240], density: [0, 1] },
  stretch: { length: [20, 1400], density: [.05, 1], speed: [40, 4000], accumulation: [.03, 1], resetDuration: [.2, 12] },
  image: { sampleX: [.5, 1], threshold: [3, 25], width: [600, 1800], x: [-300, 400] },
  video: { start: [0, 86400], end: [.1, 86400] },
  layers: { max: [1, 16], opacity: [0, 1], oldest: [0, 1], offsetX: [-180, 180], offsetY: [-100, 100], x: [-500, 500], y: [-300, 300] },
  mask: { threshold: [0, 220], feather: [1, 80], inset: [0, .08] },
  audio: { volume: [0, 1] },
};
export function normalize(value) {
  const out = structuredClone(DEFAULTS);
  for (const group of Object.keys(out)) {
    if (typeof out[group] !== 'object') continue;
    for (const key of Object.keys(out[group])) {
      const v = value?.[group]?.[key], b = bounds[group]?.[key];
      if (b && typeof v === 'number' && Number.isFinite(v)) out[group][key] = Math.max(b[0], Math.min(b[1], v));
      else if (typeof out[group][key] === 'boolean' && typeof v === 'boolean') out[group][key] = v;
    }
  }
  if (['light', 'dark'].includes(value?.mask?.background)) out.mask.background = value.mask.background;
  if (value?.mosaic?.graphic !== true) out.mosaic = structuredClone(DEFAULTS.mosaic);
  out.fragment.count = Math.round(out.fragment.count); out.fragment.split = Math.round(out.fragment.split); out.fragment.order = Math.round(out.fragment.order);
  out.temporal.max = Math.round(out.temporal.max);
  out.layers.max = Math.round(out.layers.max);
  out.layers.oldest = Math.min(out.layers.oldest, out.layers.opacity);
  out.video.end = Math.max(out.video.start + .1, out.video.end);
  return out;
}
export function loopRange(config, duration) {
  const end = Math.min(duration, config.end);
  const start = Math.max(0, Math.min(config.start, end - Math.min(.1, duration)));
  return { start, end };
}
