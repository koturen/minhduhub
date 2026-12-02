import { GAME_CONFIG, type RoomKey, type SpawnRule } from './config';
import { toWorld } from './constants';
import { isUnique, getItemDef } from './items';
import type { MapManager } from './MapManager';
import { KINDS, type FKind } from './mapData';

export interface WorldItem { uid: string; type: string; x: number; y: number; z: number; room: RoomKey | ''; onSurface: boolean }
interface Candidate { x: number; y: number; z: number; room: RoomKey | ''; onSurface: boolean; open: boolean; safe: boolean; used: boolean }
type Area = 'open' | 'safe' | 'full';

const SURFACES: FKind[] = ['desk', 'table', 'cabinet', 'crate', 'bin', 'bench', 'counter'];
const ITEM_R = 0.25;

/**
 * Random placement of loose items. Only cells the player can actually walk to are used:
 * - `open` area  = reachable from the start without passing any locked door (keys and cards are always placed here)
 * - `safe` area  = `open` plus rooms behind doors whose key is guaranteed to spawn in `open` (other quest items may use it, e.g. a device placed in the lab)
 * - `full` area  = reachable once all doors are unlocked (everything else may use it)
 * Items never overlap solid cells/doors, each other, or the player's start.
 */
export class WorldItems {
  items: WorldItem[] = [];
  readonly open: Uint8Array;
  readonly safe: Uint8Array;
  readonly full: Uint8Array;
  private seq = 0;

  constructor(private map: MapManager, private px: number, private pz: number, private extraOccupied: { x: number; z: number }[], private rng: () => number = Math.random) {
    const sx = Math.floor(px / 2), sz = Math.floor(pz / 2);
    this.open = this.flood(sx, sz, 'open');
    this.safe = this.flood(sx, sz, 'safe');
    this.full = this.flood(sx, sz, 'full');
    this.generate();
  }

  /** Flood fill over cells a player can walk through. */
  private flood(sx: number, sz: number, area: Area): Uint8Array {
    const m = this.map, seen = new Uint8Array(m.w * m.h);
    const doorAt = (x: number, y: number) => m.doorAtCell(x, y);
    const pass = (x: number, y: number) => {
      if (!m.inBounds(x, y)) return false;
      const i = m.idx(x, y);
      if (!m.floor[i] || m.solidFurn[i]) return false;
      const d = doorAt(x, y);
      if (!d || !d.locked) return true;
      if (area === 'open') return false;
      // a locked door is passable in 'safe' only when its key is guaranteed to be found in the open area
      return area === 'full' || Boolean(d.keyId && GAME_CONFIG.spawn.guaranteed.includes(d.keyId));
    };
    if (!pass(sx, sz)) return seen;
    const q: number[] = [m.idx(sx, sz)]; seen[q[0]] = 1;
    while (q.length) {
      const c = q.pop()!, cx = c % m.w, cy = Math.floor(c / m.w);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, ny = cy + dy;
        if (!pass(nx, ny)) continue;
        const ni = m.idx(nx, ny);
        if (!seen[ni]) { seen[ni] = 1; q.push(ni); }
      }
    }
    return seen;
  }

  private roomKey(cx: number, cy: number): RoomKey | '' {
    const id = this.map.roomOf[this.map.idx(cx, cy)];
    return (this.map.rooms.find((r) => r.id === id)?.key as RoomKey | undefined) ?? '';
  }

  private candidates(): Candidate[] {
    const m = this.map, cfg = GAME_CONFIG.spawn, out: Candidate[] = [];
    const r = this.rng;
    const excluded = new Set<string>(cfg.excludeRooms);
    const addFloor = (cx: number, cy: number, jitter: number) => {
      const i = m.idx(cx, cy);
      if (!this.full[i] || m.doorAtCell(cx, cy)) return;
      const room = this.roomKey(cx, cy);
      if (room && excluded.has(room)) return;
      const x = toWorld(cx) + (r() - 0.5) * 2 * jitter, z = toWorld(cy) + (r() - 0.5) * 2 * jitter;
      if (m.circleHits(x, z, ITEM_R, false)) return;
      out.push({ x, y: 0, z, room, onSurface: false, open: this.open[i] === 1, safe: this.safe[i] === 1, used: false });
    };
    for (let cy = 0; cy < m.h; cy++) for (let cx = 0; cx < m.w; cx++) addFloor(cx, cy, 0.55);
    for (const p of cfg.extraPoints) {
      const [cx, cy] = p.cell;
      if (m.inBounds(cx, cy)) addFloor(cx, cy, 0);
    }
    for (const f of m.furniture) {
      if (!SURFACES.includes(f.kind) || f.interact || f.spot) continue;
      const def = KINDS[f.kind];
      // approachable = some walkable neighbour cell
      const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [f.x + dx, f.y + dy]).filter(([x, y]) => m.inBounds(x, y) && this.full[m.idx(x, y)]);
      if (!nb.length) continue;
      const room = this.roomKey(f.x, f.y);
      if (room && excluded.has(room)) continue;
      const open = nb.some(([x, y]) => this.open[m.idx(x, y)] === 1);
      const safe = nb.some(([x, y]) => this.safe[m.idx(x, y)] === 1);
      out.push({ x: f.wx + (r() - 0.5) * (def.w - 0.5), y: def.h + 0.02, z: f.wz + (r() - 0.5) * (def.d - 0.5), room, onSurface: true, open, safe, used: false });
    }
    return out;
  }

  private generate() {
    const cfg = GAME_CONFIG.spawn, r = this.rng;
    const cands = this.candidates();
    const placed: { x: number; z: number }[] = [...this.extraOccupied];
    const order = [...cfg.guaranteed, ...Object.keys(cfg.table).filter((k) => !cfg.guaranteed.includes(k))];
    for (const type of order) {
      const rule: SpawnRule | undefined = cfg.table[type];
      if (!rule || !getItemDef(type)) continue;
      const guaranteed = cfg.guaranteed.includes(type);
      if (!guaranteed && r() > rule.chance) continue;
      const [lo, hi] = rule.count;
      let n = lo + Math.floor(r() * (Math.max(lo, hi) - lo + 1));
      if (isUnique(type)) n = Math.min(n, 1);
      const critical = guaranteed || Boolean(getItemDef(type)?.quest);
      const cat = getItemDef(type)?.category;
      const area: Area = !critical ? 'full' : cat === 'key' || cat === 'card' ? 'open' : 'safe';
      const roomOk = (c: Candidate) => rule.rooms === 'any' || (c.room !== '' && rule.rooms.includes(c.room));
      for (let k = 0; k < n; k++) {
        const pick = this.choose(cands, placed, rule, area, roomOk);
        if (!pick) continue;
        pick.used = true;
        placed.push({ x: pick.x, z: pick.z });
        this.items.push({ uid: `${type}#${++this.seq}`, type, x: pick.x, y: pick.y, z: pick.z, room: pick.room, onSurface: pick.onSurface });
      }
    }
  }

  private choose(cands: Candidate[], placed: { x: number; z: number }[], rule: SpawnRule, area: Area, roomOk: (c: Candidate) => boolean): Candidate | null {
    const cfg = GAME_CONFIG.spawn, r = this.rng;
    const minPD = rule.minPlayerDistance ?? cfg.minPlayerDistance;
    // progressively relax comfort rules (spacing, distance); walkability, area and room rules are never relaxed
    const passes: { spacing: number; pd: number; rooms: boolean }[] = [
      { spacing: cfg.minItemSpacing, pd: minPD, rooms: true },
      { spacing: cfg.minItemSpacing * 0.5, pd: minPD, rooms: true },
      { spacing: 0.8, pd: Math.min(minPD, 1.5), rooms: true },
    ];
    for (const p of passes) {
      const ok = cands.filter((c) => !c.used && (area === 'full' || (area === 'open' ? c.open : c.safe)) && (!p.rooms || roomOk(c))
        && Math.hypot(c.x - this.px, c.z - this.pz) >= p.pd
        && placed.every((o) => Math.hypot(o.x - c.x, o.z - c.z) >= p.spacing));
      if (!ok.length) continue;
      const surf = ok.filter((c) => c.onSurface), floor = ok.filter((c) => !c.onSurface);
      const pool = (r() < cfg.surfaceChance && surf.length) || !floor.length ? surf : floor;
      return pool[Math.floor(r() * pool.length)];
    }
    return null;
  }

  at(uid: string) { return this.items.find((i) => i.uid === uid); }
  take(uid: string): WorldItem | undefined {
    const i = this.items.findIndex((x) => x.uid === uid);
    return i < 0 ? undefined : this.items.splice(i, 1)[0];
  }
  has(type: string) { return this.items.some((i) => i.type === type); }
}
