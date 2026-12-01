import { ALL_SPOTS, SPOT_POOLS } from './mapData';
import type { MapManager } from './MapManager';
import { pick } from './constants';
import { GAME_CONFIG } from './config';

export type SpotItem = 'key2' | 'key3' | 'fuse' | 'phone' | 'battery';

/** Places collectibles on furniture "spots". Puzzle-locked items (key1, idcard, code) are not placed here. */
export class ItemManager {
  placed = new Map<string, SpotItem>(); // spotId -> item still lying there
  constructor(private map: MapManager) {
    const used = new Set<string>();
    const take = (item: SpotItem, pool: string[]) => {
      const free = pool.filter((s) => !used.has(s));
      const spot = pick(free.length ? free : pool);
      used.add(spot);
      this.placed.set(spot, item);
    };
    take('fuse', SPOT_POOLS.fuse);
    take('key2', SPOT_POOLS.key2);
    take('key3', SPOT_POOLS.key3);
    take('phone', SPOT_POOLS.phone);
    const rest = ALL_SPOTS.filter((s) => !used.has(s));
    for (let i = 0; i < GAME_CONFIG.spawn.spotBatteries && rest.length; i++) take('battery', [rest.splice(Math.floor(Math.random() * rest.length), 1)[0]]);
  }
  itemAt(spot: string): SpotItem | undefined { return this.placed.get(spot); }
  collect(spot: string): SpotItem | undefined { const it = this.placed.get(spot); this.placed.delete(spot); return it; }

  /** Moves one loose, non-phone item to another empty spot out of the player's sight. Returns true if moved. */
  shuffleOne(px: number, pz: number): boolean {
    const movable = [...this.placed.entries()].filter(([, it]) => it !== 'phone');
    if (!movable.length) return false;
    const [from, item] = pick(movable);
    const empty = ALL_SPOTS.filter((s) => !this.placed.has(s)).filter((s) => {
      const f = this.map.furniture.find((x) => x.spot === s);
      return f ? Math.hypot(f.wx - px, f.wz - pz) > 12 : false;
    });
    const fromF = this.map.furniture.find((x) => x.spot === from);
    if (!empty.length || !fromF || Math.hypot(fromF.wx - px, fromF.wz - pz) < 8) return false;
    this.placed.delete(from);
    this.placed.set(pick(empty), item);
    return true;
  }
}
