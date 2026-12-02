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
  /** Inventory icon name (see the LUCIDE map in ui/ItemIcon.tsx). */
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
  id: 'flashlight', name: 'Flashlight', category: 'tool', model: 'flashlight', icon: 'flashlight', color: 0xffe9a8, maxStack: 1, quest: true,
  description: 'An old but working flashlight. Press F to toggle it. He spots you more easily when it is on.',
});
registerItem({
  id: 'battery', name: 'Battery', category: 'consumable', model: 'battery', icon: 'battery', color: 0x5cff7a, maxStack: GAME_CONFIG.backpack.maxBatteries,
  description: `A spare battery for the flashlight (+${GAME_CONFIG.flashlight.batteryRestore}%). Press R to swap it in, or it is swapped automatically when the light dies.`,
});
registerItem({
  id: 'energy_cell', name: 'Energy Cell', category: 'consumable', model: 'energy', icon: 'zap', color: 0x3da5ff, maxStack: 9,
  description: 'A blue energy core for the Electric Pulse device (+1 charge). Press R to load it.',
});
registerItem({
  id: 'pulse_device', name: 'Electric Pulse Device', category: 'tool', model: 'pulse', icon: 'radio', color: 0x3da5ff, maxStack: 1, quest: true,
  description: `Fires an electric pulse that paralyses Minh Du for ${GAME_CONFIG.pulse.duration}s when he is within ${GAME_CONFIG.pulse.range} m. Press ${keyLabel(GAME_CONFIG.controls.pulse)}. Holds up to ${GAME_CONFIG.pulse.maxCharges} charges.`,
});
registerItem({
  id: 'key_storage', name: 'Storage Room Key', category: 'key', model: 'key', icon: 'key', color: 0xffd24a, maxStack: 1, quest: true,
  description: 'A brass key tagged "STORAGE". Opens the doors to the Storage Room.',
});
registerItem({
  id: 'card_lab', name: 'Computer Lab Access Card', category: 'card', model: 'card', icon: 'card', color: 0x55d6ff, maxStack: 1, quest: true,
  description: 'A magnetic card with a blue "LAB" stripe. Opens the doors to the Computer Lab.',
});
registerItem({
  id: 'note_guard', name: "Guard's Note", category: 'note', model: 'note', icon: 'note', color: 0xf5ecc8, maxStack: 1,
  description: "The security guard's crumpled note.",
  text: () => 'Guard: "I locked the Storage Room and the Computer Lab. The key and the card are somewhere around the halls, classrooms, library or lobby..."',
});
registerItem({
  id: 'note_diary', name: 'Diary Page', category: 'note', model: 'note', icon: 'note', color: 0xf5ecc8, maxStack: 1,
  description: "A student's diary page.",
  text: () => 'Diary: "He hears every sound. Running is loud, crouching is almost silent. Don\'t use the flashlight when he is near."',
});
registerItem({
  id: 'note_pulse', name: 'Manual: Electric Pulse', category: 'note', model: 'note', icon: 'note', color: 0xbfe3ff, maxStack: 1,
  description: 'Instructions for the experimental device.',
  text: () => `Technical manual: the Electric Pulse device immobilises him for ${GAME_CONFIG.pulse.duration} seconds, up to ${GAME_CONFIG.pulse.maxCharges} charges. Use it when he is within ${GAME_CONFIG.pulse.range} m. Reload with energy cells (${keyLabel(GAME_CONFIG.controls.reload)}).`,
});

/** How the original furniture-spot items (ItemManager) are drawn. */
export const SPOT_VISUAL: Record<'key2' | 'key3' | 'fuse' | 'phone' | 'battery', { model: ModelKind; color: number }> = {
  key2: { model: 'key', color: 0xffd24a }, key3: { model: 'key', color: 0xd8dde6 },
  fuse: { model: 'fuse', color: 0xff8a3c }, phone: { model: 'phone', color: 0x66ddff }, battery: { model: 'battery', color: 0x5cff7a },
};
