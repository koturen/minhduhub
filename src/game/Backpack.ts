import { GAME_CONFIG } from './config';
import { getItemDef } from './items';

export interface BagEntry { id: string; count: number }

/** Stack-based backpack for the extra items (flashlight, keys, batteries, notes, device...). Quest items of the original game stay in InventorySystem. */
export class Backpack {
  private stacks = new Map<string, number>();
  capacity = GAME_CONFIG.backpack.capacity;

  count(id: string) { return this.stacks.get(id) ?? 0; }
  has(id: string) { return this.count(id) > 0; }
  slotsUsed() { return this.stacks.size; }

  canAdd(id: string, n = 1): boolean {
    const def = getItemDef(id);
    if (!def) return false;
    const have = this.count(id);
    if (have + n > def.maxStack) return false;
    return have > 0 || this.stacks.size < this.capacity;
  }
  add(id: string, n = 1): boolean {
    if (!this.canAdd(id, n)) return false;
    this.stacks.set(id, this.count(id) + n);
    return true;
  }
  remove(id: string, n = 1): boolean {
    const have = this.count(id);
    if (have < n) return false;
    if (have === n) this.stacks.delete(id); else this.stacks.set(id, have - n);
    return true;
  }
  /** Forces a stack to exactly n (clamped to the item's max stack). Used for the engine.batteryCount compatibility accessor. */
  setCount(id: string, n: number) {
    const max = getItemDef(id)?.maxStack ?? n;
    const v = Math.max(0, Math.min(max, Math.floor(n)));
    if (v === 0) this.stacks.delete(id); else this.stacks.set(id, v);
  }
  list(): BagEntry[] { return [...this.stacks.entries()].map(([id, count]) => ({ id, count })); }
  /** Cheap change-detection key for the HUD. */
  signature() { return this.list().map((e) => `${e.id}:${e.count}`).join('|'); }
}
