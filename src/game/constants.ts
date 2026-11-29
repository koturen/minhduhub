export const CELL = 2;
export const WALL_H = 3.2;
export const PLAYER_R = 0.3;
export const AI_R = 0.42;
export const EYE_STAND = 1.65;
export const EYE_CROUCH = 0.95;
export const MAP_W = 44;
export const MAP_H = 34;

export const toWorld = (c: number) => c * CELL + CELL / 2;
export const toCell = (w: number) => Math.floor(w / CELL);
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const rand = (a: number, b: number) => a + Math.random() * (b - a);
export const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];
export function angleDiff(a: number, b: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}
