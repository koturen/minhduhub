import { useEffect, useRef, useState } from 'react';
import { Backpack as BackpackIcon, X } from 'lucide-react';
import { getEngine } from '../engineRef';
import { buildEntries, entryInfo, type Entry } from '../itemInfo';
import { useGameStore } from '../store';
import { ItemIcon, ItemIcon3D } from './ItemIcon';

/** Backpack panel: opens with B / Tab (or the HUD button), eases in and out, lists collected items with quantities. */
export default function Backpack() {
  const open = useGameStore((s) => s.backpackOpen);
  const inv = useGameStore((s) => s.hud.inv);
  const bag = useGameStore((s) => s.hud.bag);
  const pulse = useGameStore((s) => s.hud.pulse);
  const gateCode = useGameStore((s) => s.hud.gateCode);
  const [mounted, setMounted] = useState(open);
  const [selected, setSelected] = useState(0);
  const [inspect, setInspect] = useState(false);
  const [angle, setAngle] = useState(20);
  const drag = useRef<number | null>(null);
  const panel = useRef<HTMLDivElement>(null);

  // keep mounted while the closing animation plays
  useEffect(() => {
    if (open) { setMounted(true); setSelected(0); setInspect(false); return; }
    const t = setTimeout(() => setMounted(false), 220);
    return () => clearTimeout(t);
  }, [open]);
  useEffect(() => { if (open) panel.current?.focus(); }, [open, mounted]);

  if (!mounted) return null;
  const entries: Entry[] = buildEntries(inv, bag);
  const sel = entries[Math.min(selected, entries.length - 1)];
  const info = sel ? entryInfo(sel.id) : null;
  const close = () => getEngine()?.toggleBackpack(false);

  const onKey = (e: React.KeyboardEvent) => {
    if (!entries.length) return;
    const n = entries.length;
    if (e.code === 'ArrowRight' || e.code === 'ArrowDown') { setSelected((i) => (i + 1) % n); e.preventDefault(); }
    else if (e.code === 'ArrowLeft' || e.code === 'ArrowUp') { setSelected((i) => (i - 1 + n) % n); e.preventDefault(); }
    else if (e.code === 'Enter' && sel) { getEngine()?.useItem(sel.id); e.preventDefault(); }
    else if (e.code === 'KeyI') setInspect((v) => !v);
  };

  return (
    <div className="backpack-backdrop pointer-events-auto absolute inset-0 z-30 grid place-items-center p-3" data-open={open} onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Backpack" onKeyDown={onKey}
        className="backpack-panel flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden border border-red-950 bg-zinc-950/95 text-sm shadow-2xl outline-none">
        <header className="flex items-center justify-between border-b border-red-950 px-4 py-2">
          <h2 className="font-horror flex items-center gap-2 text-xl text-red-500"><BackpackIcon size={18} />BACKPACK</h2>
          <div className="flex items-center gap-3 text-xs text-zinc-500">
            <span className="hidden sm:inline">The game keeps running while this is open</span>
            <button className="border border-zinc-700 p-1 hover:border-red-500" onClick={close} aria-label="Close backpack"><X size={16} /></button>
          </div>
        </header>

        {entries.length === 0 || !sel || !info ? (
          <p className="p-10 text-center text-zinc-400">Your backpack is empty.<br /><span className="text-xs text-zinc-600">Search the school for items.</span></p>
        ) : (
          <div className="grid min-h-0 flex-1 gap-0 overflow-auto sm:grid-cols-[minmax(0,13rem)_1fr]">
            <ul className="flex gap-2 overflow-x-auto border-b border-red-950 p-3 sm:flex-col sm:overflow-y-auto sm:border-b-0 sm:border-r" aria-label="Items">
              {entries.map((e, i) => (
                <li key={e.id} className="shrink-0">
                  <button onClick={() => { setSelected(i); setInspect(false); }} aria-pressed={i === selected}
                    className={`relative flex w-full items-center gap-2 border px-2 py-1.5 text-left transition-colors ${i === selected ? 'border-amber-500 bg-amber-950/40' : 'border-zinc-800 hover:border-zinc-600'} ${e.state === 'used' ? 'opacity-50' : ''}`}>
                    <ItemIcon id={e.id} size={34} />
                    <span className="hidden whitespace-nowrap sm:block">{entryInfo(e.id).name}</span>
                    <span className="ml-auto border border-zinc-700 bg-black px-1.5 text-xs tabular-nums text-amber-300">×{e.qty}{e.total ? `/${e.total}` : ''}</span>
                  </button>
                </li>
              ))}
            </ul>

            <section className="flex flex-col gap-3 p-4">
              <div className="flex flex-col items-center gap-2 sm:flex-row sm:items-start">
                <div className={`grid place-items-center border border-zinc-800 bg-black/60 ${inspect ? 'cursor-grab p-6' : 'p-4'}`}
                  onPointerDown={(e) => { if (!inspect) return; drag.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId); }}
                  onPointerMove={(e) => { if (drag.current === null) return; setAngle((a) => a + (e.clientX - drag.current!) * 0.8); drag.current = e.clientX; }}
                  onPointerUp={() => { drag.current = null; }}>
                  <ItemIcon3D id={sel.id} size={inspect ? 150 : 104} angle={angle} spinning={!inspect} />
                </div>
                <div className="space-y-2">
                  <h3 className="font-horror text-2xl text-zinc-100">{info.name} <span className="text-amber-300">×{sel.qty}{sel.total ? `/${sel.total}` : ''}</span></h3>
                  <p className="text-zinc-300">{info.description}</p>
                  {sel.text && <p className="border border-amber-900 bg-amber-950/30 px-3 py-2 text-xs italic text-amber-200">{sel.text}</p>}
                  {sel.id === 'pulse_device' && <p className="text-xs text-sky-300">Charges: {pulse.charges}/{pulse.max}{pulse.cells > 0 ? ` · spare energy cells: ${pulse.cells}` : ''}</p>}
                  {sel.id === 'code' && gateCode && <p className="border border-amber-700 bg-amber-950/40 px-3 py-2 font-mono text-lg tracking-[0.4em] text-amber-300">{gateCode}</p>}
                  {info.use && <p className="text-xs text-zinc-500"><b className="text-zinc-400">Use:</b> {info.use}</p>}
                  <p className="text-xs">{sel.state === 'used' ? <span className="text-green-500">✔ Used</span> : <span className="text-amber-400">In your backpack</span>}</p>
                </div>
              </div>
              <div className="mt-auto flex flex-wrap gap-2">
                {!sel.text && <button className="menu-btn !w-auto !px-5 !py-2 !tracking-widest" disabled={sel.state === 'used'} onClick={() => getEngine()?.useItem(sel.id)}>USE</button>}
                <button className="menu-btn !w-auto !px-5 !py-2 !tracking-widest" aria-pressed={inspect} onClick={() => setInspect((v) => !v)}>{inspect ? 'STOP INSPECTING' : 'INSPECT'}</button>
              </div>
            </section>
          </div>
        )}
        <footer className="border-t border-red-950 px-4 py-1.5 text-xs text-zinc-500">B / Tab: close · Arrows: select · Enter: use · I: inspect (drag to rotate) · R: reload battery / energy cell</footer>
      </div>
    </div>
  );
}
