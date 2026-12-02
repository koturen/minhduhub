import type { ReactNode } from 'react';
import { Battery, BatteryCharging, CreditCard, FileText, Flashlight, Key, Package, Radio } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { getItemDef } from '../items';
import type { EntryId, QuestEntryId } from '../itemInfo';

/** Icons for registered items that have no hand-drawn artwork below (by ItemDef.icon). */
const LUCIDE: Record<string, LucideIcon> = { flashlight: Flashlight, battery: Battery, zap: BatteryCharging, radio: Radio, key: Key, card: CreditCard, note: FileText };

const ART: Record<QuestEntryId, ReactNode> = {
  keyfrag: (
    <g>
      <circle cx="22" cy="24" r="12" fill="#d4a72c" stroke="#7a5a10" strokeWidth="3" />
      <circle cx="22" cy="24" r="5" fill="#111" />
      <path d="M32 28 L56 40 L52 46 L46 43 L44 49 L38 46 L30 33 Z" fill="#d4a72c" stroke="#7a5a10" strokeWidth="3" strokeLinejoin="round" />
      <path d="M44 41 l4 5" stroke="#7a5a10" strokeWidth="2" />
    </g>
  ),
  battery: (
    <g>
      <rect x="14" y="20" width="34" height="26" rx="4" fill="#2a2a2a" stroke="#9ca3af" strokeWidth="3" />
      <rect x="48" y="28" width="6" height="10" rx="1.5" fill="#9ca3af" />
      <rect x="19" y="25" width="7" height="16" rx="1" fill="#4ade80" />
      <rect x="29" y="25" width="7" height="16" rx="1" fill="#4ade80" />
      <rect x="39" y="25" width="5" height="16" rx="1" fill="#166534" />
    </g>
  ),
  fuse: (
    <g>
      <rect x="10" y="26" width="8" height="12" rx="2" fill="#b45309" />
      <rect x="46" y="26" width="8" height="12" rx="2" fill="#b45309" />
      <rect x="16" y="22" width="32" height="20" rx="5" fill="#e7e5e4" stroke="#a8a29e" strokeWidth="3" />
      <path d="M22 32 H42" stroke="#f97316" strokeWidth="3" strokeLinecap="round" strokeDasharray="6 4" />
    </g>
  ),
  idcard: (
    <g>
      <rect x="8" y="16" width="48" height="32" rx="4" fill="#e5e7eb" stroke="#6b7280" strokeWidth="3" />
      <rect x="13" y="22" width="14" height="16" rx="2" fill="#6b7280" />
      <circle cx="20" cy="28" r="3.5" fill="#e5e7eb" />
      <path d="M31 24 H50 M31 31 H46 M31 38 H42" stroke="#6b7280" strokeWidth="3" strokeLinecap="round" />
      <rect x="8" y="42" width="48" height="6" fill="#b91c1c" />
    </g>
  ),
  code: (
    <g>
      <path d="M16 10 H44 L52 18 V54 H16 Z" fill="#fde68a" stroke="#a16207" strokeWidth="3" strokeLinejoin="round" />
      <path d="M44 10 V18 H52" fill="none" stroke="#a16207" strokeWidth="3" />
      <path d="M22 26 H44 M22 33 H40" stroke="#92400e" strokeWidth="3" strokeLinecap="round" />
      <text x="22" y="48" fontSize="11" fontFamily="monospace" fontWeight="bold" fill="#7f1d1d">####</text>
    </g>
  ),
  phone: (
    <g>
      <rect x="19" y="8" width="26" height="48" rx="5" fill="#1f2937" stroke="#9ca3af" strokeWidth="3" />
      <rect x="23" y="14" width="18" height="30" rx="2" fill="#0e7490" />
      <path d="M28 38 V34 M32 38 V30" stroke="#a5f3fc" strokeWidth="3" strokeLinecap="round" />
      <circle cx="32" cy="50" r="2.5" fill="#9ca3af" />
      <path d="M22 17 L36 29" stroke="#ffffff" strokeOpacity=".25" strokeWidth="2" />
    </g>
  ),
};

export function ItemIcon({ id, size = 40, className }: { id: EntryId; size?: number; className?: string }) {
  const art = (ART as Record<string, ReactNode | undefined>)[id];
  if (art) return <svg viewBox="0 0 64 64" width={size} height={size} className={className} aria-hidden="true">{art}</svg>;
  const def = getItemDef(id);
  const Icon = (def && LUCIDE[def.icon]) || Package;
  const color = def ? `#${def.color.toString(16).padStart(6, '0')}` : '#d4d4d8';
  return <span className={className} style={{ width: size, height: size, color }} aria-hidden="true"><Icon size={size * 0.82} style={{ margin: size * 0.09 }} /></span>;
}

/** A "3D" icon: three stacked copies of the artwork in a preserve-3d container that spins (or follows the drag angle). */
export function ItemIcon3D({ id, size = 120, angle, spinning }: { id: EntryId; size?: number; angle: number; spinning: boolean }) {
  return (
    <div className="icon3d-scene" style={{ width: size, height: size }}>
      <div className={`icon3d ${spinning ? 'icon3d-spin' : ''}`} style={spinning ? undefined : { transform: `rotateY(${angle}deg) rotateX(-8deg)` }}>
        {[-6, 0, 6].map((z, i) => (
          <div key={z} className="icon3d-layer" style={{ transform: `translateZ(${z}px)`, filter: i === 1 ? 'none' : 'brightness(.55)' }}>
            <ItemIcon id={id} size={size} />
          </div>
        ))}
      </div>
    </div>
  );
}
