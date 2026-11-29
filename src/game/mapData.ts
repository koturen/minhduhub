// Static layout of the abandoned school. Coordinates are grid cells (1 cell = 2 world units).
export interface RoomDef { id: number; key: string; name: string; x0: number; y0: number; x1: number; y1: number; floor: number; wall: number }

export const ROOMS: RoomDef[] = [
  { id: 0, key: 'hall', name: 'Hành lang', x0: 2, y0: 14, x1: 41, y1: 16, floor: 0x55534d, wall: 0x8a877c },
  { id: 1, key: 'classA', name: 'Phòng học 1A', x0: 2, y0: 3, x1: 11, y1: 12, floor: 0x5c563f, wall: 0x948d70 },
  { id: 2, key: 'classB', name: 'Phòng học 1B', x0: 13, y0: 3, x1: 22, y1: 12, floor: 0x4a5c52, wall: 0x7a9185 },
  { id: 3, key: 'teachers', name: 'Phòng giáo viên', x0: 24, y0: 3, x1: 31, y1: 12, floor: 0x674d3d, wall: 0x9c7b66 },
  { id: 4, key: 'lab', name: 'Phòng máy tính', x0: 33, y0: 3, x1: 41, y1: 12, floor: 0x3e4f5a, wall: 0x6a8799 },
  { id: 5, key: 'library', name: 'Thư viện', x0: 2, y0: 18, x1: 12, y1: 28, floor: 0x58402f, wall: 0x906b4c },
  { id: 6, key: 'bath', name: 'Nhà vệ sinh', x0: 14, y0: 18, x1: 19, y1: 23, floor: 0x4f6b6c, wall: 0x8cb3b3 },
  { id: 7, key: 'storage', name: 'Nhà kho', x0: 21, y0: 18, x1: 26, y1: 23, floor: 0x4a4036, wall: 0x7a695a },
  { id: 8, key: 'security', name: 'Phòng bảo vệ', x0: 28, y0: 18, x1: 33, y1: 23, floor: 0x43435a, wall: 0x6e6e96 },
  { id: 9, key: 'lobby', name: 'Sảnh chính', x0: 35, y0: 18, x1: 41, y1: 29, floor: 0x5e5050, wall: 0x927b7b },
  { id: 10, key: 'exit', name: 'Lối thoát', x0: 37, y0: 31, x1: 39, y1: 32, floor: 0x2f4a2f, wall: 0x4d7a4d },
];
// extra carved rectangles: [x0,y0,x1,y1,roomId]
export const OPENINGS: [number, number, number, number, number][] = [[36, 17, 40, 17, 9]];

export interface DoorDef { id: string; x: number; y: number; orient: 'h' | 'v'; locked?: 'security'; gate?: boolean }
export const DOORS: DoorDef[] = [
  { id: 'd-a', x: 6, y: 13, orient: 'h' }, { id: 'd-b', x: 17, y: 13, orient: 'h' },
  { id: 'd-t', x: 27, y: 13, orient: 'h' }, { id: 'd-l', x: 37, y: 13, orient: 'h' },
  { id: 'd-lib', x: 7, y: 17, orient: 'h' }, { id: 'd-bath', x: 16, y: 17, orient: 'h' },
  { id: 'd-st', x: 23, y: 17, orient: 'h' }, { id: 'd-sec', x: 30, y: 17, orient: 'h', locked: 'security' },
  { id: 'd-ab', x: 12, y: 7, orient: 'v' }, { id: 'd-bt', x: 23, y: 7, orient: 'v' }, { id: 'd-tl', x: 32, y: 7, orient: 'v' },
  { id: 'd-libbath', x: 13, y: 20, orient: 'v' }, { id: 'd-bathst', x: 20, y: 20, orient: 'v' },
  { id: 'gate', x: 38, y: 30, orient: 'h', gate: true },
];

export const LAMPS: { x: number; y: number; hall?: boolean }[] = [
  ...[4, 10, 16, 22, 28, 34, 40].map((x) => ({ x, y: 15, hall: true })),
  { x: 6, y: 7 }, { x: 17, y: 7 }, { x: 27, y: 7 }, { x: 37, y: 7 },
  { x: 6, y: 22 }, { x: 6, y: 26 }, { x: 16, y: 21 }, { x: 23, y: 21 }, { x: 30, y: 21 },
  { x: 38, y: 21 }, { x: 38, y: 26 },
];

export const PLAYER_START: [number, number] = [4, 11];
export const AI_START: [number, number] = [38, 24];
export const EXIT_Y = 31; // cell row that counts as "outside"

// Patrol waypoints (all verified free cells).
export const WAYPOINTS: [number, number][] = [
  [4, 15], [12, 15], [20, 15], [28, 15], [36, 15],
  [4, 5], [15, 11], [27, 7], [37, 6], [7, 19], [16, 20], [23, 20], [30, 20], [38, 24], [38, 27],
];

export type FKind = 'desk' | 'table' | 'locker' | 'shelf' | 'cabinet' | 'crate' | 'bin' | 'computer' | 'stall' | 'bench' | 'counter' | 'board' | 'fusebox';
export interface KindDef { w: number; h: number; d: number; color: number; solid: boolean; tall: boolean }
export const KINDS: Record<FKind, KindDef> = {
  desk: { w: 1.5, h: 0.8, d: 1.0, color: 0x7a5232, solid: true, tall: false },
  table: { w: 1.7, h: 0.9, d: 1.5, color: 0x6b4a30, solid: true, tall: false },
  locker: { w: 1.0, h: 2.2, d: 1.0, color: 0x4f6275, solid: true, tall: true },
  shelf: { w: 1.7, h: 2.3, d: 0.8, color: 0x5a3b25, solid: true, tall: true },
  cabinet: { w: 1.3, h: 1.5, d: 0.9, color: 0x6a6a64, solid: true, tall: false },
  crate: { w: 1.3, h: 1.0, d: 1.3, color: 0x8a6a3c, solid: true, tall: false },
  bin: { w: 0.8, h: 0.7, d: 0.8, color: 0x3d4a3d, solid: true, tall: false },
  computer: { w: 1.6, h: 0.8, d: 1.0, color: 0x3a3f46, solid: true, tall: false },
  stall: { w: 1.7, h: 2.5, d: 1.7, color: 0x6c8c8c, solid: true, tall: true },
  bench: { w: 1.8, h: 0.5, d: 0.8, color: 0x5a4332, solid: true, tall: false },
  counter: { w: 1.8, h: 1.1, d: 1.0, color: 0x6a5a50, solid: true, tall: false },
  board: { w: 2.6, h: 1.3, d: 0.05, color: 0xe6e6dc, solid: false, tall: false },
  fusebox: { w: 0.8, h: 1.0, d: 0.2, color: 0x555a60, solid: false, tall: false },
};

export type InteractKind = 'hide' | 'board' | 'drawer' | 'bookdesk' | 'terminal' | 'fusebox';
export interface FurnitureDef { id: string; kind: FKind; x: number; y: number; interact?: InteractKind; spot?: string; wall?: 'n' | 's' | 'e' | 'w' }

export function buildFurniture(): FurnitureDef[] {
  const out: FurnitureDef[] = [];
  const add = (kind: FKind, x: number, y: number, extra: Partial<FurnitureDef> = {}) => out.push({ id: `${kind}-${x}-${y}`, kind, x, y, ...extra });
  const grid = (kind: FKind, xs: number[], ys: number[], skip: (x: number, y: number) => boolean = () => false) => {
    for (const y of ys) for (const x of xs) if (!skip(x, y)) add(kind, x, y);
  };
  // Classroom A
  grid('desk', [3, 5, 7, 9], [6, 8, 10]);
  add('locker', 11, 3, { interact: 'hide' }); add('locker', 2, 12, { interact: 'hide' });
  add('board', 6, 3, { interact: 'board', wall: 'n' });
  add('cabinet', 2, 3, { spot: 'ca-cabinet' });
  // Classroom B
  grid('desk', [14, 16, 18, 20], [5, 7, 9]);
  add('table', 17, 3, { spot: 'cb-desk' }); add('cabinet', 22, 11, { spot: 'cb-cabinet' });
  add('locker', 13, 12, { interact: 'hide' }); add('locker', 22, 3, { interact: 'hide' });
  // Teachers' room
  grid('desk', [25, 28], [5, 9]);
  add('cabinet', 29, 3, { interact: 'drawer' }); add('shelf', 31, 10, { spot: 'tch-shelf' });
  add('locker', 24, 3, { interact: 'hide' });
  // Computer lab
  grid('computer', [34, 36, 38, 40], [4, 8], (x, y) => x === 38 && y === 4);
  add('computer', 38, 4, { interact: 'terminal' });
  add('shelf', 41, 11, { spot: 'lab-shelf' });
  add('locker', 33, 12, { interact: 'hide' }); add('locker', 41, 3, { interact: 'hide' });
  // Library
  grid('shelf', [4, 6, 8, 10], [21, 22, 23, 24, 25, 26], (x, y) => x === 10 && y === 26);
  add('shelf', 10, 26, { spot: 'lib-shelf' });
  add('table', 3, 19, { interact: 'bookdesk' });
  add('locker', 2, 28, { interact: 'hide' }); add('locker', 12, 28, { interact: 'hide' });
  // Bathroom
  add('stall', 19, 19, { interact: 'hide' }); add('stall', 19, 21, { interact: 'hide' });
  add('counter', 14, 22); add('bin', 17, 22, { spot: 'bath-bin' });
  // Storage
  add('shelf', 22, 19); add('shelf', 24, 19, { spot: 'st-shelf' });
  add('crate', 22, 22); add('crate', 25, 22, { spot: 'st-crate' });
  add('locker', 26, 18, { interact: 'hide' });
  // Security
  add('desk', 32, 19, { spot: 'sec-desk' }); add('computer', 28, 19); add('locker', 28, 23, { interact: 'hide' });
  // Lobby
  add('bench', 36, 22, { spot: 'lobby-bench' }); add('bench', 40, 22);
  add('bench', 36, 26); add('bench', 40, 26);
  add('counter', 38, 20, { spot: 'lobby-desk' });
  add('locker', 35, 29, { interact: 'hide' }); add('locker', 41, 29, { interact: 'hide' });
  add('fusebox', 41, 24, { interact: 'fusebox', wall: 'e' });
  return out;
}

// Which spots each collectible may use.
export const SPOT_POOLS = {
  fuse: ['st-crate', 'st-shelf', 'bath-bin'],
  key2: ['cb-desk', 'cb-cabinet', 'tch-shelf', 'ca-cabinet', 'bath-bin'],
  key3: ['lab-shelf', 'lobby-desk', 'lobby-bench', 'lib-shelf', 'st-shelf'],
  phone: ['sec-desk'],
};
export const ALL_SPOTS = ['ca-cabinet', 'cb-desk', 'cb-cabinet', 'tch-shelf', 'lab-shelf', 'lib-shelf', 'bath-bin', 'st-shelf', 'st-crate', 'lobby-bench', 'lobby-desk'];
