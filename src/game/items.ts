import { GAME_CONFIG, keyLabel } from './config';

/** Visual model kinds (see scene/models.ts). */
export type ModelKind = 'flashlight' | 'key' | 'card' | 'battery' | 'energy' | 'note' | 'pulse' | 'fuse' | 'phone';
export type ItemCategory = 'tool' | 'consumable' | 'key' | 'card' | 'note';

export interface ItemDef {
  /** Unique id – also the key used in config tables and door locks. */
  id: string;
  name: string;
  description: string;
  category: ItemCategory;
  model: ModelKind;
  /** Inventory icon name (see ui/BackpackUI.tsx ICONS). */
  icon: string;
  /** Hex colour used by the model accent, the glow and the HUD. */
  color: number;
  /** Stackable items share one backpack slot. Unique items can only exist once. */
  maxStack: number;
  /** Quest items are always spawned in the always-reachable area. */
  quest?: boolean;
  /** Notes: text shown when picked up and in the Backpack list. */
  text?: () => string;
}

const defs = new Map<string, ItemDef>();
export function registerItem(def: ItemDef): ItemDef { defs.set(def.id, def); return def; }
export function getItemDef(id: string): ItemDef | undefined { return defs.get(id); }
export function allItemDefs(): ItemDef[] { return [...defs.values()]; }
export const isUnique = (id: string) => (getItemDef(id)?.maxStack ?? 1) <= 1;

registerItem({
  id: 'flashlight', name: 'Đèn pin', category: 'tool', model: 'flashlight', icon: 'flashlight', color: 0xffe9a8, maxStack: 1, quest: true,
  description: 'Đèn pin cũ nhưng còn sáng. Nhấn F để bật/tắt. Hắn dễ thấy bạn hơn khi bật đèn.',
});
registerItem({
  id: 'battery', name: 'Pin', category: 'consumable', model: 'battery', icon: 'battery', color: 0x5cff7a, maxStack: 9,
  description: `Pin cho đèn pin (+${GAME_CONFIG.flashlight.batteryRestore}%). Nhấn R để thay, hoặc tự thay khi đèn tắt.`,
});
registerItem({
  id: 'energy_cell', name: 'Pin năng lượng', category: 'consumable', model: 'energy', icon: 'zap', color: 0x3da5ff, maxStack: 9,
  description: 'Lõi năng lượng xanh cho Thiết bị Xung điện (+1 lần sạc). Nhấn R để nạp.',
});
registerItem({
  id: 'pulse_device', name: 'Chích Điện Da Đen', category: 'tool', model: 'pulse', icon: 'radio', color: 0x3da5ff, maxStack: 1, quest: true,
  description: `Phát xung điện làm Minh Đù tê liệt ${GAME_CONFIG.pulse.duration}s khi hắn trong tầm ${GAME_CONFIG.pulse.range}m. Nhấn ${keyLabel(GAME_CONFIG.controls.pulse)}. Tối đa ${GAME_CONFIG.pulse.maxCharges} lần sạc.`,
});
registerItem({
  id: 'key_storage', name: 'Chìa khóa Nhà kho', category: 'key', model: 'key', icon: 'key', color: 0xffd24a, maxStack: 1, quest: true,
  description: 'Chìa khóa đồng có nhãn "KHO". Mở các cửa vào Nhà kho.',
});
registerItem({
  id: 'card_lab', name: 'Thẻ truy cập Phòng máy', category: 'card', model: 'card', icon: 'card', color: 0x55d6ff, maxStack: 1, quest: true,
  description: 'Thẻ từ có vạch xanh "LAB". Mở các cửa vào Phòng máy tính.',
});
registerItem({
  id: 'note_guard', name: 'Ghi chú của bảo vệ', category: 'note', model: 'note', icon: 'note', color: 0xf5ecc8, maxStack: 1,
  description: 'Tờ giấy nhàu của bác bảo vệ.',
  text: () => 'Bảo vệ: "Tôi khóa Nhà kho và Phòng máy lại rồi. Chìa và thẻ cứ để đâu đó trong khu hành lang, lớp học, thư viện hay sảnh..."',
});
registerItem({
  id: 'note_diary', name: 'Trang nhật ký', category: 'note', model: 'note', icon: 'note', color: 0xf5ecc8, maxStack: 1,
  description: 'Trang nhật ký của một học sinh.',
  text: () => 'Nhật ký: "Hắn nghe thấy mọi tiếng động. Chạy thì ồn, khom người thì gần như im lặng. Đừng bật đèn pin khi hắn ở gần."',
});
registerItem({
  id: 'note_pulse', name: 'Tài liệu: Xung điện', category: 'note', model: 'note', icon: 'note', color: 0xbfe3ff, maxStack: 1,
  description: 'Bản hướng dẫn thiết bị thử nghiệm.',
  text: () => `Tài liệu kỹ thuật: Thiết bị Xung điện làm hắn bất động ${GAME_CONFIG.pulse.duration} giây, tối đa ${GAME_CONFIG.pulse.maxCharges} lần sạc. Dùng khi hắn trong ${GAME_CONFIG.pulse.range}m. Pin năng lượng nạp thêm bằng R.`,
});

/** How the original furniture-spot items (ItemManager) are drawn. */
export const SPOT_VISUAL: Record<'key2' | 'key3' | 'fuse' | 'phone' | 'battery', { model: ModelKind; color: number }> = {
  key2: { model: 'key', color: 0xffd24a }, key3: { model: 'key', color: 0xd8dde6 },
  fuse: { model: 'fuse', color: 0xff8a3c }, phone: { model: 'phone', color: 0x66ddff }, battery: { model: 'battery', color: 0x5cff7a },
};
