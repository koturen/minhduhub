import { AI_R, CELL, MAP_H, MAP_W, toCell, toWorld } from './constants';
import { GAME_CONFIG } from './config';
import { buildFurniture, DOORS, KINDS, LAMPS, OPENINGS, ROOMS, type FurnitureDef, type RoomDef } from './mapData';

export interface Door {
  id: string; x: number; y: number; orient: 'h' | 'v';
  locked: boolean; gate: boolean; open: boolean; anim: number; aiPass: boolean;
  /** Item id (items.ts) of the key/card that unlocks this door, if it is key-locked. */
  keyId?: string;
}
export interface Furniture extends FurnitureDef { wx: number; wz: number }

export class MapManager {
  readonly w = MAP_W;
  readonly h = MAP_H;
  readonly rooms = ROOMS;
  floor = new Uint8Array(MAP_W * MAP_H);
  roomOf = new Int8Array(MAP_W * MAP_H).fill(-1);
  solidFurn = new Uint8Array(MAP_W * MAP_H);
  tallFurn = new Uint8Array(MAP_W * MAP_H);
  explored = new Uint8Array(MAP_W * MAP_H);
  furniture: Furniture[] = [];
  doors: Door[] = [];
  lamps = LAMPS.map((l) => ({ ...l, wx: toWorld(l.x), wz: toWorld(l.y) }));
  private doorAt = new Map<number, Door>();

  constructor() {
    const carve = (r: RoomDef) => {
      for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) { this.floor[this.idx(x, y)] = 1; this.roomOf[this.idx(x, y)] = r.id; }
    };
    ROOMS.forEach(carve);
    for (const [x0, y0, x1, y1, id] of OPENINGS) {
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { this.floor[this.idx(x, y)] = 1; this.roomOf[this.idx(x, y)] = id; }
    }
    for (const d of DOORS) {
      const i = this.idx(d.x, d.y);
      this.floor[i] = 1;
      if (this.roomOf[i] < 0) this.roomOf[i] = d.gate ? 9 : 0;
      const keyId = d.gate || d.locked ? undefined : GAME_CONFIG.doorLocks[d.id];
      const door: Door = { id: d.id, x: d.x, y: d.y, orient: d.orient, locked: Boolean(d.locked || d.gate || keyId), gate: Boolean(d.gate), open: false, anim: 0, aiPass: !d.gate, keyId };
      this.doors.push(door);
      this.doorAt.set(i, door);
    }
    for (const f of buildFurniture()) {
      const fur: Furniture = { ...f, wx: toWorld(f.x), wz: toWorld(f.y) };
      this.furniture.push(fur);
      const def = KINDS[f.kind];
      const i = this.idx(f.x, f.y);
      if (def.solid) this.solidFurn[i] = 1;
      if (def.tall) this.tallFurn[i] = 1;
    }
  }

  idx(x: number, y: number) { return y * this.w + x; }
  inBounds(x: number, y: number) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  doorAtCell(x: number, y: number): Door | undefined { return this.doorAt.get(this.idx(x, y)); }
  roomAtWorld(x: number, z: number): number { const cx = toCell(x), cy = toCell(z); return this.inBounds(cx, cy) ? this.roomOf[this.idx(cx, cy)] : -1; }
  roomName(id: number) { return this.rooms.find((r) => r.id === id)?.name ?? ''; }

  solidPlayer(cx: number, cy: number): boolean {
    if (!this.inBounds(cx, cy)) return true;
    const i = this.idx(cx, cy);
    if (!this.floor[i] || this.solidFurn[i]) return true;
    const d = this.doorAt.get(i);
    return Boolean(d && !d.open);
  }
  solidAI(cx: number, cy: number): boolean {
    if (!this.inBounds(cx, cy)) return true;
    const i = this.idx(cx, cy);
    if (!this.floor[i] || this.solidFurn[i]) return true;
    const d = this.doorAt.get(i);
    return Boolean(d && !d.aiPass && !d.open);
  }
  blocksSight(cx: number, cy: number): boolean {
    if (!this.inBounds(cx, cy)) return true;
    const i = this.idx(cx, cy);
    if (!this.floor[i] || this.tallFurn[i]) return true;
    const d = this.doorAt.get(i);
    return Boolean(d && !d.open);
  }

  circleHits(x: number, z: number, r: number, ai: boolean): boolean {
    const x0 = toCell(x - r), x1 = toCell(x + r), z0 = toCell(z - r), z1 = toCell(z + r);
    for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) {
      if (!(ai ? this.solidAI(cx, cz) : this.solidPlayer(cx, cz))) continue;
      const minX = cx * CELL, minZ = cz * CELL;
      const px = Math.max(minX, Math.min(x, minX + CELL)), pz = Math.max(minZ, Math.min(z, minZ + CELL));
      const dx = x - px, dz = z - pz;
      if (dx * dx + dz * dz < r * r) return true;
    }
    return false;
  }

  /** Axis-separated movement so the mover slides along walls and never enters solid cells. */
  move(x: number, z: number, dx: number, dz: number, r: number, ai = false): [number, number] {
    let nx = x + dx;
    if (this.circleHits(nx, z, r, ai)) nx = x;
    let nz = z + dz;
    if (this.circleHits(nx, nz, r, ai)) nz = z;
    return [nx, nz];
  }

  hasLOS(ax: number, az: number, bx: number, bz: number): boolean {
    const dist = Math.hypot(bx - ax, bz - az);
    const steps = Math.ceil(dist / 0.35);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (this.blocksSight(toCell(ax + (bx - ax) * t), toCell(az + (bz - az) * t))) return false;
    }
    return true;
  }

  walkableLine(ax: number, az: number, bx: number, bz: number, r = AI_R): boolean {
    const dist = Math.hypot(bx - ax, bz - az);
    const steps = Math.ceil(dist / 0.3);
    for (let i = 0; i <= steps; i++) {
      const t = steps === 0 ? 0 : i / steps;
      if (this.circleHits(ax + (bx - ax) * t, az + (bz - az) * t, r * 0.95, true)) return false;
    }
    return true;
  }

  nearestFree(cx: number, cy: number): [number, number] | null {
    if (!this.solidAI(cx, cy)) return [cx, cy];
    for (let r = 1; r < 6; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      if (!this.solidAI(cx + dx, cy + dy)) return [cx + dx, cy + dy];
    }
    return null;
  }

  /** A* over the grid; doors are passable for the AI. Returns smoothed world waypoints. */
  findPath(sx: number, sz: number, tx: number, tz: number): [number, number][] | null {
    const s = this.nearestFree(toCell(sx), toCell(sz));
    const g = this.nearestFree(toCell(tx), toCell(tz));
    if (!s || !g) return null;
    const W = this.w, N = W * this.h;
    const gScore = new Float32Array(N).fill(Infinity);
    const came = new Int32Array(N).fill(-1);
    const closed = new Uint8Array(N);
    const open: number[] = [];
    const f = new Float32Array(N);
    const start = this.idx(s[0], s[1]), goal = this.idx(g[0], g[1]);
    const h = (i: number) => {
      const dx = Math.abs((i % W) - g[0]), dy = Math.abs(Math.floor(i / W) - g[1]);
      return Math.max(dx, dy) + 0.414 * Math.min(dx, dy);
    };
    gScore[start] = 0; f[start] = h(start); open.push(start);
    while (open.length) {
      let bi = 0;
      for (let k = 1; k < open.length; k++) if (f[open[k]] < f[open[bi]]) bi = k;
      const cur = open.splice(bi, 1)[0];
      if (cur === goal) break;
      closed[cur] = 1;
      const cx = cur % W, cy = Math.floor(cur / W);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = cx + dx, ny = cy + dy;
        if (this.solidAI(nx, ny)) continue;
        if (dx && dy && (this.solidAI(cx + dx, cy) || this.solidAI(cx, cy + dy))) continue;
        const ni = this.idx(nx, ny);
        if (closed[ni]) continue;
        const ng = gScore[cur] + (dx && dy ? 1.414 : 1);
        if (ng < gScore[ni]) {
          gScore[ni] = ng; came[ni] = cur; f[ni] = ng + h(ni);
          if (!open.includes(ni)) open.push(ni);
        }
      }
    }
    if (came[goal] < 0 && goal !== start) return null;
    const cells: [number, number][] = [];
    for (let c = goal; c !== -1; c = came[c]) { cells.push([toWorld(c % W), toWorld(Math.floor(c / W))]); if (c === start) break; }
    cells.reverse();
    // string-pull: skip waypoints that have a clear straight line
    const out: [number, number][] = [];
    let ax = sx, az = sz, i = 0;
    while (i < cells.length) {
      let j = cells.length - 1;
      while (j > i && !this.walkableLine(ax, az, cells[j][0], cells[j][1])) j--;
      out.push(cells[j]);
      ax = cells[j][0]; az = cells[j][1]; i = j + 1;
    }
    return out;
  }

  randomFreeNear(cx: number, cy: number, radius: number): [number, number] {
    for (let k = 0; k < 30; k++) {
      const x = cx + Math.floor(Math.random() * (radius * 2 + 1)) - radius;
      const y = cy + Math.floor(Math.random() * (radius * 2 + 1)) - radius;
      if (!this.solidAI(x, y)) return [toWorld(x), toWorld(y)];
    }
    return [toWorld(cx), toWorld(cy)];
  }

  markExplored(wx: number, wz: number, radius = 3) {
    const cx = toCell(wx), cy = toCell(wz);
    for (let y = cy - radius; y <= cy + radius; y++) for (let x = cx - radius; x <= cx + radius; x++) {
      if (this.inBounds(x, y)) this.explored[this.idx(x, y)] = 1;
    }
  }
}
