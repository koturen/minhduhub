import { Battery, BatteryCharging, CreditCard, FileText, Flashlight, Key, Package, Radio, Zap } from 'lucide-react';
import { GAME_CONFIG, keyLabel } from '../config';
import { getItemDef } from '../items';
import { useGameStore } from '../store';
import type { LucideIcon } from 'lucide-react';

/** Inventory icons by ItemDef.icon. Unknown names fall back to a generic package icon. */
const ICONS: Record<string, LucideIcon> = {
  flashlight: Flashlight,
  battery: Battery,
  zap: BatteryCharging,
  radio: Radio,
  key: Key,
  card: CreditCard,
  note: FileText,
};

export function ItemIcon({ name, size = 18 }: { name: string; size?: number }) {
  const C = ICONS[name] ?? Package;
  return <C size={size} />;
}

const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

/** Compact row of Backpack stacks next to the quest-item slots. */
export function BagRow() {
  const bag = useGameStore((s) => s.hud.bag);
  if (!bag.length) return null;
  return (
    <ul className="flex flex-wrap justify-end gap-1" aria-label="Ba lô">
      {bag.map((e) => {
        const d = getItemDef(e.id);
        if (!d) return null;
        return (
          <li key={e.id} className="slot relative" data-s="held" style={{ color: hex(d.color), borderColor: hex(d.color) }} title={`${d.name}${e.count > 1 ? ` ×${e.count}` : ''}: ${d.description}`}>
            <ItemIcon name={d.icon} />
            {e.count > 1 && <span className="absolute -bottom-1 -right-1 rounded bg-black px-1 text-[10px] leading-4 text-zinc-100">{e.count}</span>}
            <span className="sr-only">{d.name}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** Full Backpack list (Tab): names, counts, descriptions and note text. */
export function BackpackPanel() {
  const open = useGameStore((s) => s.backpackOpen);
  const bag = useGameStore((s) => s.hud.bag);
  if (!open) return null;
  return (
    <div className="hud-panel absolute left-1/2 top-1/2 max-h-[70%] w-[min(92%,30rem)] -translate-x-1/2 -translate-y-1/2 overflow-auto p-4" role="dialog" aria-label="Ba lô">
      <p className="font-horror text-xl tracking-widest text-red-500">BA LÔ · {bag.length}/{GAME_CONFIG.backpack.capacity}</p>
      {bag.length === 0 && <p className="mt-2 text-zinc-400">Ba lô trống. Hãy khám phá ngôi trường.</p>}
      <ul className="mt-2 space-y-2">
        {bag.map((e) => {
          const d = getItemDef(e.id);
          if (!d) return null;
          return (
            <li key={e.id} className="flex gap-3 border-t border-red-950 pt-2" >
              <span className="mt-0.5" style={{ color: hex(d.color) }}><ItemIcon name={d.icon} size={22} /></span>
              <div>
                <p className="font-bold text-zinc-100">{d.name}{e.count > 1 ? ` ×${e.count}` : ''} <span className="text-xs font-normal text-zinc-500">#{d.id}</span></p>
                <p className="text-xs text-zinc-400">{d.description}</p>
                {d.text && <p className="mt-1 text-xs text-amber-300">{d.text()}</p>}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-center text-xs text-zinc-500">[{GAME_CONFIG.controls.backpack === 'Tab' ? 'Tab' : GAME_CONFIG.controls.backpack}] đóng</p>
    </div>
  );
}

/** Electric Pulse charges, cooldown and stored energy cells. */
export function PulseHud() {
  const p = useGameStore((s) => s.hud.pulse);
  if (!p.owned) return null;
  return (
    <div className={`hud-panel pulse-panel flex items-center gap-2 px-2 py-1.5 ${p.ready ? 'pulse-ready' : ''}`} role="status" aria-label={`Thiết bị Xung điện ${p.charges}/${p.max}`}>
      <Radio size={18} className={p.ready ? 'text-cyan-300' : 'text-zinc-500'} />
      <span className="flex gap-1" aria-hidden>
        {Array.from({ length: p.max }, (_, i) => <span key={i} className="pip" data-on={i < p.charges} />)}
      </span>
      <span className="text-xs text-zinc-300">{p.charges}/{p.max}</span>
      <span className="text-xs text-zinc-500">{p.charges <= 0 ? 'HẾT NĂNG LƯỢNG' : p.cd > 0 ? `nạp ${p.cd.toFixed(1)}s` : `[${keyLabel(GAME_CONFIG.controls.pulse)}]`}</span>
      {p.cells > 0 && <span className="flex items-center gap-0.5 text-xs text-sky-300" title="Pin năng lượng dự trữ – nhấn R để nạp"><Zap size={12} />{p.cells} [R]</span>}
    </div>
  );
}

/** Blue flash when the pulse fires. */
export function PulseFlash() {
  const a = useGameStore((s) => s.hud.pulse.anim);
  if (a <= 0.02) return null;
  return <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(circle, rgba(120,200,255,.25), rgba(40,120,255,.55))', opacity: a }} />;
}
