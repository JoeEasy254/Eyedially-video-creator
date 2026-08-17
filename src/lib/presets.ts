export interface Preset {
  id: string;
  label: string;
  width: number;
  height: number;
  fps: number;
}

/**
 * Social-media target sizes. Every preset uses a stacked simulation/code split;
 * only the overall canvas changes.
 */
export const PRESETS: Preset[] = [
  { id: "youtube", label: "YouTube — 1920×1080", width: 1920, height: 1080, fps: 60 },
  { id: "tiktok", label: "TikTok — 1080×1920", width: 1080, height: 1920, fps: 60 },
  { id: "facebook_feed", label: "Facebook Feed — 1280×720", width: 1280, height: 720, fps: 60 },
  { id: "facebook_reels", label: "Facebook Reels/Stories — 1080×1920", width: 1080, height: 1920, fps: 60 },
  { id: "instagram_square", label: "Instagram Square — 1080×1080", width: 1080, height: 1080, fps: 60 },
  { id: "instagram_reels", label: "Instagram Reels/Stories — 1080×1920", width: 1080, height: 1920, fps: 60 },
  { id: "twitter", label: "Twitter / X — 1280×720", width: 1280, height: 720, fps: 60 },
];

export const DEFAULT_PRESET = PRESETS[0];

export function getPreset(id: string): Preset {
  return PRESETS.find((p) => p.id === id) ?? DEFAULT_PRESET;
}
