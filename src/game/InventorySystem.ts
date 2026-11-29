export type ItemId = 'key1' | 'key2' | 'key3' | 'fuse' | 'idcard' | 'code' | 'phone';
export type ItemState = 'missing' | 'held' | 'used';
export const ITEM_IDS: ItemId[] = ['key1', 'key2', 'key3', 'fuse', 'idcard', 'code', 'phone'];
export const ITEM_LABEL: Record<ItemId, string> = {
  key1: 'Mảnh chìa khóa 1', key2: 'Mảnh chìa khóa 2', key3: 'Mảnh chìa khóa 3',
  fuse: 'Cầu chì điện', idcard: 'Thẻ học sinh', code: 'Mật mã cổng', phone: 'Điện thoại',
};

export class InventorySystem {
  private state: Record<ItemId, ItemState> = { key1: 'missing', key2: 'missing', key3: 'missing', fuse: 'missing', idcard: 'missing', code: 'missing', phone: 'missing' };
  get(id: ItemId): ItemState { return this.state[id]; }
  has(id: ItemId) { return this.state[id] !== 'missing'; }
  held(id: ItemId) { return this.state[id] === 'held'; }
  add(id: ItemId) { if (this.state[id] === 'missing') this.state[id] = 'held'; }
  use(id: ItemId) { this.state[id] = 'used'; }
  keys() { return (['key1', 'key2', 'key3'] as ItemId[]).filter((k) => this.has(k)).length; }
  /** Every required item is in hand (fuse must already be installed). */
  complete() { return this.keys() === 3 && this.state.fuse === 'used' && this.has('idcard') && this.has('code') && this.has('phone'); }
  count() { return ITEM_IDS.filter((i) => this.has(i)).length; }
  snapshot(): Record<ItemId, ItemState> { return { ...this.state }; }
}
