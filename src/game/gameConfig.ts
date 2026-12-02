/**
 * Central tuning file. Every number below can be edited without touching game logic.
 * Distances are world units (1 map cell = 2 units).
 */

/** Minh Du proximity -> screen / audio effects. Arrays are sampled at "levels" 0..3:
 *  level 0 = far (>= approaching distance)   level 1 = at the "close" distance
 *  level 2 = at the "extreme" distance       level 3 = at contact distance
 *  Values between levels are interpolated, so effects change smoothly with real distance. */
export const PROXIMITY = {
  distances: { approaching: 22, close: 12, extreme: 6, contact: 1.2 },
  vignette: [0, 0.3, 0.65, 0.95],      // 0..1 darkness at screen edges
  tint: [0, 0.2, 0.55, 0.9],           // 0..1 shift toward dark red
  noise: [0, 0, 0.5, 1],               // 0..1 static opacity (starts in "close")
  glitch: [0, 0, 0.15, 1],             // 0..1 slice/glitch bars
  shake: [0, 0, 0, 1],                 // 0..1 camera shake (extreme tier only)
  heartbeatBpm: [50, 70, 105, 150],
  audioApproaching: [0, 0.6, 1, 1],    // gain multiplier of the "approaching" loop
  audioNear: [0, 0, 0.55, 1],          // gain multiplier of the "near" loop
  audioRate: [1, 1.05, 1.15, 1.25],    // playback-rate (intensity) of both loops
};

export const SHAKE = {
  maxPosition: 0.035,   // world units at full intensity
  maxRotation: 0.022,   // radians at full intensity
  frequency: 28,        // Hz-ish
};

export const JUMP = {
  height: 0.75,         // jump apex in world units (metres)
  cooldown: 0.35,       // seconds after landing before the next jump
  gravity: 18,          // units / s^2
  airControl: 1,        // 1 = full steering in the air, 0 = none
  sound: true,          // play the optional jump / landing sounds
  takeoffNoise: 34,     // noise (0..100) generated when jumping (can attract Minh Du)
  landNoise: 28,
};

export const BACKPACK = {
  batteryRecharge: 45,  // % restored by one battery
  maxBatteries: 5,
};

export const HUD = {
  controlsHintSeconds: 25, // how long the control hint stays at the start of a run
  toastSeconds: 4.2,
};
