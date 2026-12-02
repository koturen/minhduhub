import { PROXIMITY } from './gameConfig';

export type ProximityTier = 'far' | 'approaching' | 'close' | 'extreme';

export interface ProximityState {
  distance: number;
  /** Continuous 0..3 (see gameConfig.PROXIMITY). */
  level: number;
  tier: ProximityTier;
  vignette: number; tint: number; noise: number; glitch: number; shake: number;
  heartbeatBpm: number; audioApproaching: number; audioNear: number; audioRate: number;
}

const sample = (arr: number[], level: number) => {
  const l = Math.max(0, Math.min(3, level));
  const i = Math.min(2, Math.floor(l));
  return arr[i] + (arr[i + 1] - arr[i]) * (l - i);
};

export const FAR_STATE: ProximityState = {
  distance: Infinity, level: 0, tier: 'far', vignette: 0, tint: 0, noise: 0, glitch: 0, shake: 0,
  heartbeatBpm: 0, audioApproaching: 0, audioNear: 0, audioRate: 1,
};

/** Pure function: real player<->Minh Du distance in, effect intensities out. */
export function computeProximity(distance: number, active = true, cfg = PROXIMITY): ProximityState {
  const d = cfg.distances;
  if (!active || !(distance < d.approaching)) return { ...FAR_STATE, distance };
  let level: number;
  if (distance > d.close) level = (d.approaching - distance) / (d.approaching - d.close);
  else if (distance > d.extreme) level = 1 + (d.close - distance) / (d.close - d.extreme);
  else level = 2 + Math.min(1, (d.extreme - distance) / (d.extreme - d.contact));
  const tier: ProximityTier = level <= 0 ? 'far' : level < 1 ? 'approaching' : level < 2 ? 'close' : 'extreme';
  return {
    distance, level, tier,
    vignette: sample(cfg.vignette, level), tint: sample(cfg.tint, level), noise: sample(cfg.noise, level),
    glitch: sample(cfg.glitch, level), shake: sample(cfg.shake, level),
    heartbeatBpm: level > 0 ? sample(cfg.heartbeatBpm, level) : 0,
    audioApproaching: sample(cfg.audioApproaching, level), audioNear: sample(cfg.audioNear, level),
    audioRate: sample(cfg.audioRate, level),
  };
}
