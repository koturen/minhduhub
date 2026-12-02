/**
 * Audio cue configuration. To use your own sound, drop a file at the path below (same name)
 * or change `file`. Any format the browser can decode works (mp3, ogg, wav).
 * If a file is missing or cannot be decoded, the game falls back to a built-in synthesised sound
 * and keeps running. An empty `file` ('') means "use the built-in sound".
 */
export type CueId = 'jumpscare' | 'minhdu_near' | 'minhdu_approaching' | 'jump' | 'ambient';

export interface CueConfig {
  file: string;
  group: 'sfx' | 'music';
  /** 0..1, multiplied by the SFX/Music/Master volumes from Settings. */
  volume: number;
  /** Looping layers are driven by Minh Du's distance (minhdu_*) or play continuously (ambient). */
  loop?: boolean;
  /** Minimum time between two plays of this cue (trigger limit). */
  cooldownMs?: number;
  /** Maximum plays per run (trigger limit). */
  maxPlays?: number;
  /** false = ignore new triggers while the previous play is still sounding. */
  allowOverlap?: boolean;
  /** Playback timing. */
  delayMs?: number;
  startOffsetSec?: number;
  maxDurationSec?: number;
  playbackRate?: number;
}

const BASE = `${import.meta.env?.BASE_URL ?? '/'}assets/audio/`;

export const CUES: Record<CueId, CueConfig> = {
  jumpscare: { file: `${BASE}jumpscare.mp3`, group: 'sfx', volume: 1, cooldownMs: 5000, maxPlays: 3, allowOverlap: false, delayMs: 0, startOffsetSec: 0 },
  minhdu_approaching: { file: `${BASE}minhdu_approaching.mp3`, group: 'sfx', volume: 0.8, loop: true },
  minhdu_near: { file: `${BASE}minhdu_near.mp3`, group: 'sfx', volume: 0.9, loop: true },
  // Optional cues: leave file '' to use the built-in synthesised sound.
  jump: { file: '', group: 'sfx', volume: 0.6, cooldownMs: 150, allowOverlap: false },
  ambient: { file: '', group: 'music', volume: 0.7, loop: true },
};
