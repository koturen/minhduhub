import type { BagEntry } from './Backpack';
import { GAME_CONFIG, keyLabel } from './config';
import type { ItemId, ItemState } from './InventorySystem';
import { getItemDef } from './items';

/** Original quest-item entries. Any id registered in items.ts (flashlight, energy cell, pulse device, keys, notes...) is an entry too. */
export type EntryId = string;
export type QuestEntryId = 'keyfrag' | 'battery' | 'fuse' | 'idcard' | 'code' | 'phone';

export interface EntryInfo { name: string; description: string; use: string; needs: string }
const QUEST_INFO: Record<QuestEntryId, EntryInfo> = {
  keyfrag: {
    name: 'Key Fragment',
    description: 'A jagged piece of a brass key. Three fragments fit together into the key for the main gate.',
    use: 'Insert them at the exit gate panel in the Main Lobby.',
    needs: 'You can only use key fragments at the exit gate. Face the gate panel in the Main Lobby.',
  },
  battery: {
    name: 'Battery',
    description: 'A spare battery. Restores part of your flashlight charge. Press R to use one quickly.',
    use: 'Recharge the flashlight.',
    needs: 'No spare batteries.',
  },
  fuse: {
    name: 'Power Fuse',
    description: 'A ceramic fuse. The school fuse box in the Main Lobby is missing one, which is why everything is dark.',
    use: 'Install it in the fuse box (Main Lobby).',
    needs: 'Nothing to use the fuse on here. Find the fuse box on the east wall of the Main Lobby.',
  },
  idcard: {
    name: 'Student ID Card',
    description: 'A scuffed student card with a very unfriendly photo. It opens the Security Room and logs you into the Computer Lab terminal.',
    use: 'Swipe it at the Security Room door or the Computer Lab terminal.',
    needs: 'Nothing to swipe the card on here. Try the Security Room door or the Computer Lab terminal.',
  },
  code: {
    name: 'Gate Code',
    description: 'A scribbled note with the 4-digit code for the exit gate keypad.',
    use: 'Type it on the exit gate keypad.',
    needs: 'The code is typed on the exit gate keypad in the Main Lobby.',
  },
  phone: {
    name: 'Phone',
    description: 'A scratched phone with one bar of signal. It is how you call for rescue once the gate is open.',
    use: 'Used automatically at the exit gate panel.',
    needs: 'The phone is used at the exit gate panel in the Main Lobby.',
  },
};


const DOOR_NAMES: Record<string, string> = { key_storage: 'the Storage Room', card_lab: 'the Computer Lab' };

/** Name / description / usage text for any backpack entry (original quest items and registered items alike). */
export function entryInfo(id: EntryId): EntryInfo {
  const q = (QUEST_INFO as Record<string, EntryInfo | undefined>)[id];
  if (q) return q;
  const d = getItemDef(id);
  if (!d) return { name: id, description: '', use: '', needs: '' };
  const door = DOOR_NAMES[id] ?? 'a locked door';
  switch (d.id) {
    case 'flashlight': return { name: d.name, description: d.description, use: 'Toggle it on or off (F).', needs: 'Press F to toggle the flashlight.' };
    case 'energy_cell': return { name: d.name, description: d.description, use: `Load it into the Electric Pulse device (${keyLabel(GAME_CONFIG.controls.reload)}).`, needs: 'You need the Electric Pulse device first, and it must not be fully charged.' };
    case 'pulse_device': return { name: d.name, description: d.description, use: `Fire it with ${keyLabel(GAME_CONFIG.controls.pulse)} while you are playing.`, needs: `The device cannot be fired from the Backpack. Close it and press ${keyLabel(GAME_CONFIG.controls.pulse)}.` };
    default:
      if (d.category === 'key' || d.category === 'card') return { name: d.name, description: d.description, use: `Use it on ${door}'s locked door.`, needs: `Face the locked door of ${door} to use this.` };
      return { name: d.name, description: d.description, use: d.category === 'note' ? 'Just read it.' : '', needs: '' };
  }
}

export interface Entry { id: EntryId; qty: number; total?: number; state: ItemState; /** note text, if any */ text?: string }

const BAG_ORDER = ['flashlight', 'pulse_device', 'battery', 'energy_cell', 'key_storage', 'card_lab'];

/** Builds the list of backpack entries (collected items only) from the quest-item snapshot and the Backpack stacks. */
export function buildEntries(inv: Record<ItemId, ItemState>, bag: BagEntry[]): Entry[] {
  const out: Entry[] = [];
  const keys = (['key1', 'key2', 'key3'] as ItemId[]).filter((k) => inv[k] !== 'missing');
  if (keys.length) out.push({ id: 'keyfrag', qty: keys.length, total: 3, state: keys.every((k) => inv[k] === 'used') ? 'used' : 'held' });
  for (const id of BAG_ORDER) { const e = bag.find((b) => b.id === id); if (e) out.push({ id, qty: e.count, state: 'held' }); }
  for (const id of ['fuse', 'idcard', 'code', 'phone'] as const) if (inv[id] !== 'missing') out.push({ id, qty: 1, state: inv[id] });
  for (const e of bag) { const d = getItemDef(e.id); if (d?.category === 'note') out.push({ id: e.id, qty: 1, state: 'held', text: d.text?.() }); }
  return out;
}
