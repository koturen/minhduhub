import { useEffect, useRef } from 'react';
import { AlertTriangle, Backpack as BackpackIcon, Battery, Eye, EyeOff, Flashlight, Heart, Radio, Zap } from 'lucide-react';
import { CELL, MAP_H, MAP_W } from '../constants';
import { getEngine } from '../engineRef';
import { GAME_CONFIG, HUD as HUD_CFG, keyLabel } from '../config';
import type { ItemId } from '../InventorySystem';
import { buildEntries, type EntryId } from '../itemInfo';
import { getItemDef } from '../items';
import { useGameStore } from '../store';
import { ItemIcon } from './ItemIcon';

function Bar({ value, color, label, icon }: { value: number; color: string; label: string; icon?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-1.5" role="meter" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
      <span className="flex w-4 justify-center text-zinc-400">{icon}</span>
      <span className="w-12 text-[10px] uppercase tracking-wider text-zinc-500">{label}</span>
      <div className="h-1.5 w-20 bg-white/10 sm:w-28"><div className={`h-full ${color} transition-[width] duration-100`} style={{ width: `${value}%` }} /></div>
    </div>
  );
}

function Pip({ id, label, state, text }: { id: EntryId; label: string; state: 'missing' | 'held' | 'used'; text?: string }) {
  return (
    <li className={`relative grid h-7 w-7 place-items-center border sm:h-8 sm:w-8 ${state === 'missing' ? 'border-zinc-800 opacity-30 grayscale' : state === 'used' ? 'border-green-800 opacity-70' : 'border-amber-600/70'} bg-black/50`}
      title={`${label}: ${state === 'missing' ? 'not found' : state === 'used' ? 'used' : 'collected'}`}>
      <ItemIcon id={id} size={20} />
      {text && <span className="absolute -bottom-1 -right-1 bg-black px-0.5 text-[9px] leading-3 text-amber-300">{text}</span>}
      <span className="sr-only">{label}</span>
    </li>
  );
}

function StatusPips() {
  const inv = useGameStore((s) => s.hud.inv);
  const batteries = useGameStore((s) => s.hud.batteries);
  const bag = useGameStore((s) => s.hud.bag);
  const keys = (['key1', 'key2', 'key3'] as ItemId[]).filter((k) => inv[k] !== 'missing').length;
  const keyState = keys === 0 ? 'missing' : (['key1', 'key2', 'key3'] as ItemId[]).every((k) => inv[k] === 'used') ? 'used' : 'held';
  return (
    <ul className="flex gap-1" aria-label="Important items">
      <Pip id="keyfrag" label="Key fragments" state={keyState} text={`${keys}/3`} />
      <Pip id="fuse" label="Fuse" state={inv.fuse} />
      <Pip id="idcard" label="Student ID" state={inv.idcard} />
      <Pip id="code" label="Gate code" state={inv.code} />
      <Pip id="phone" label="Phone" state={inv.phone} />
      <Pip id="battery" label="Spare batteries" state={batteries > 0 ? 'held' : 'missing'} text={batteries > 0 ? `×${batteries}` : undefined} />
      {bag.filter((e) => e.id !== 'battery' && e.id !== 'pulse_device' && getItemDef(e.id)?.category !== 'note').map((e) => (
        <Pip key={e.id} id={e.id} label={getItemDef(e.id)?.name ?? e.id} state="held" text={e.count > 1 ? `×${e.count}` : undefined} />
      ))}
    </ul>
  );
}

/** Electric Pulse: charges, cooldown, ready glow and spare energy cells. */
function PulseHud() {
  const p = useGameStore((s) => s.hud.pulse);
  if (!p.owned) return null;
  return (
    <div className={`hud-panel pulse-panel flex items-center gap-2 px-2 py-1.5 ${p.ready ? 'pulse-ready' : ''}`} role="status" aria-label={`Electric Pulse ${p.charges} of ${p.max} charges`}>
      <Radio size={18} className={p.ready ? 'text-cyan-300' : 'text-zinc-500'} />
      <span className="flex gap-1" aria-hidden>{Array.from({ length: p.max }, (_, i) => <span key={i} className="pip" data-on={i < p.charges} />)}</span>
      <span className="text-xs text-zinc-300">{p.charges}/{p.max}</span>
      <span className="text-xs text-zinc-500">{p.charges <= 0 ? 'EMPTY' : p.cd > 0 ? `recharging ${p.cd.toFixed(1)}s` : `[${keyLabel(GAME_CONFIG.controls.pulse)}]`}</span>
      {p.cells > 0 && <span className="flex items-center gap-0.5 text-xs text-sky-300" title="Spare energy cells – press R to load"><Zap size={12} />{p.cells} [{keyLabel(GAME_CONFIG.controls.reload)}]</span>}
    </div>
  );
}

/** Blue screen flash right after the pulse fires. */
function PulseFlash() {
  const a = useGameStore((s) => s.hud.pulse.anim);
  if (a <= 0.02) return null;
  return <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(circle, rgba(120,200,255,.25), rgba(40,120,255,.55))', opacity: a }} />;
}

function Minimap() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const S = 4;
    const draw = () => {
      const e = getEngine(); const c = ref.current; const g = c?.getContext('2d');
      if (!e || !c || !g) return;
      g.clearRect(0, 0, c.width, c.height);
      g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, 0, c.width, c.height);
      const m = e.map;
      for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
        const i = m.idx(x, y);
        if (!m.explored[i] || !m.floor[i]) continue;
        g.fillStyle = m.solidFurn[i] ? '#3f3f46' : '#71717a';
        g.fillRect(x * S, y * S, S, S);
      }
      for (const d of m.doors) if (m.explored[m.idx(d.x, d.y)]) { g.fillStyle = d.gate ? '#16a34a' : d.open ? '#a16207' : '#ca8a04'; g.fillRect(d.x * S, d.y * S, S, S); }
      const p = e.player;
      g.save(); g.translate((p.x / CELL) * S, (p.z / CELL) * S); g.rotate(Math.atan2(-Math.cos(p.yaw), -Math.sin(p.yaw)));
      g.fillStyle = '#ef4444'; g.beginPath(); g.moveTo(5, 0); g.lineTo(-3, 3); g.lineTo(-3, -3); g.closePath(); g.fill(); g.restore();
    };
    draw();
    const id = setInterval(draw, 160);
    return () => clearInterval(id);
  }, []);
  return <canvas ref={ref} width={MAP_W * 4} height={MAP_H * 4} className="h-auto w-24 border border-white/10 sm:w-36" aria-label="Minimap" role="img" />;
}

function Prompt({ text }: { text: string }) {
  const m = /^\[(\w+)\]\s*(.*)$/.exec(text);
  return (
    <p className="flex items-center gap-2 bg-black/55 px-3 py-1 text-sm text-zinc-100">
      {m && <kbd className="border border-amber-500/80 bg-black px-1.5 font-bold text-amber-300">{m[1]}</kbd>}
      <span>{m ? m[2] : text}</span>
    </p>
  );
}

export default function HUD() {
  const hud = useGameStore((s) => s.hud);
  const toasts = useGameStore((s) => s.toasts);
  const banner = useGameStore((s) => s.banner);
  const minimap = useGameStore((s) => s.settings.minimap);
  const heartbeat = useGameStore((s) => s.settings.heartbeat);
  const puzzle = useGameStore((s) => s.puzzle);
  const backpack = useGameStore((s) => s.backpackOpen);
  const locked = useGameStore((s) => s.locked);
  const touch = useGameStore((s) => s.isTouch);
  const showControls = useGameStore((s) => s.showControls);
  const freeCursor = Boolean(puzzle) || backpack;
  const hint = hud.time < HUD_CFG.controlsHintSeconds || showControls;

  return (
    <div className="pointer-events-none absolute inset-0 z-20 text-sm">
      <PulseFlash />
      {hud.hidden && <div className="absolute inset-0" style={{ background: 'linear-gradient(to bottom, rgba(0,0,0,.96) 0 42%, rgba(0,0,0,.25) 42% 58%, rgba(0,0,0,.96) 58% 100%)' }} />}
      {hud.hidden && <p className="absolute inset-x-0 bottom-28 text-center text-zinc-300">Hiding… hold your breath. Press E to come out.</p>}

      {/* objective (top-left, compact) */}
      <div className="absolute left-2 top-2 max-w-[15rem] bg-black/45 px-2.5 py-1.5 sm:left-3 sm:top-3 sm:max-w-xs">
        <p className="font-horror text-[10px] tracking-[0.2em] text-red-500">CHAPTER {hud.chapter} · OBJECTIVE</p>
        <p className="text-xs leading-snug text-zinc-100 sm:text-sm">{hud.objective}</p>
        {hud.notes.length > 0 && <ul className="mt-1 text-[11px] text-amber-300/90">{hud.notes.map((n) => <li key={n}>📝 {n}</li>)}</ul>}
      </div>

      {/* top-right: minimap + threat dot */}
      <div className="absolute right-2 top-2 flex flex-col items-end gap-1.5 sm:right-3 sm:top-3">
        {minimap && <div className={touch ? 'w-20' : ''}><Minimap /></div>}
        {hud.aiDisabled > 0 && <p className="flex items-center gap-1 border border-cyan-500/70 bg-black/55 px-2 py-0.5 text-[11px] text-cyan-300" role="status"><Zap size={12} />MINH DU DISABLED · {hud.aiDisabled}s</p>}
        <p className={`flex items-center gap-1 bg-black/45 px-2 py-0.5 text-[11px] ${hud.hunted === 2 ? 'text-red-400' : hud.hunted === 1 ? 'text-amber-400' : 'text-zinc-500'}`}>
          {hud.hunted === 0 ? <EyeOff size={12} /> : <Eye size={12} />}
          {hud.hunted === 2 ? 'Hunted' : hud.hunted === 1 ? 'Suspicious' : hud.aiDisabled > 0 ? 'Disabled' : 'Unseen'}
        </p>
        {!hud.power && !touch && <p className="flex items-center gap-1 bg-black/45 px-2 py-0.5 text-[11px] text-red-400"><Zap size={12} />No power</p>}
      </div>

      {/* crosshair: dot normally, ring when something can be interacted with */}
      {!freeCursor && (
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" aria-hidden="true">
          <div className={`rounded-full transition-all duration-150 ${hud.prompt ? 'h-5 w-5 border border-amber-300/90' : 'h-1.5 w-1.5 bg-white/70'}`} />
        </div>
      )}
      {hud.prompt && !freeCursor && <div className="absolute inset-x-0 top-[56%] flex justify-center px-4"><Prompt text={hud.prompt} /></div>}

      {banner && (
        <div className="absolute inset-x-0 top-[18%] px-4 text-center">
          <p className="font-horror glitch text-2xl sm:text-5xl">{banner.title}</p>
          <p className="mt-2 text-xs text-zinc-200 sm:text-base">{banner.sub}</p>
        </div>
      )}

      {/* notifications: item pickups, invalid actions, info */}
      <div className="absolute inset-x-0 bottom-[7.5rem] flex flex-col items-center gap-1 px-4 text-center sm:bottom-24" aria-live="polite">
        {toasts.map((t) => (
          <p key={t.id} role="status" className={`toast flex items-center gap-2 px-3 py-1 text-xs sm:text-sm ${t.kind === 'warn' ? 'border border-red-700/80 bg-red-950/80 text-red-100' : t.kind === 'pickup' ? 'border border-amber-600/70 bg-black/75 text-amber-100' : 'bg-black/65 text-zinc-100'}`}>
            {t.kind === 'warn' && <AlertTriangle size={14} className="shrink-0 text-red-400" />}
            {t.kind === 'pickup' && t.icon && <ItemIcon id={t.icon as EntryId} size={18} />}
            {t.text}
          </p>
        ))}
      </div>

      {hint && !touch && (
        <p className="absolute inset-x-0 bottom-2 hidden text-center text-[11px] text-zinc-500 sm:block">
          WASD move · Shift run · Ctrl crouch · Space jump · E interact · F flashlight · LMB pulse · B backpack · R reload · H hide this
        </p>
      )}

      {/* bottom-left: vitals */}
      <div className={`absolute bottom-2 space-y-1 bg-black/40 p-1.5 sm:bottom-6 sm:p-2 ${touch ? "left-[8.5rem]" : "left-2 sm:left-3"}`}>
        <Bar value={hud.stamina} color="bg-zinc-300" label="Stamina" />
        <Bar value={hud.battery} color={hud.battery < 20 ? 'bg-red-600' : 'bg-yellow-500'} label="Light" icon={hud.flashlight ? <Flashlight size={12} className="text-yellow-400" /> : <Battery size={12} />} />
        <Bar value={hud.noise} color="bg-red-700" label="Noise" />
        {heartbeat && hud.bpm > 0 && (
          <div className="flex items-center gap-1.5 text-red-500" aria-label={`Heartbeat ${hud.bpm} beats per minute`}>
            <span className="flex w-4 justify-center"><Heart size={13} className="heart" style={{ animationDuration: `${60 / hud.bpm}s` }} fill="currentColor" /></span>
            <span className="text-[10px] tabular-nums tracking-wider">{hud.bpm} BPM</span>
          </div>
        )}
      </div>

      {/* bottom-right: backpack button + item status */}
      <div className="absolute bottom-2 right-2 flex flex-col items-end gap-1.5 sm:bottom-6 sm:right-3">
        <PulseHud />
        <StatusPips />
        {!touch && <button className="pointer-events-auto flex items-center gap-2 border border-zinc-700 bg-black/60 px-3 py-1 text-xs hover:border-amber-500"
          onClick={() => getEngine()?.toggleBackpack()} aria-label="Open backpack (B)">
          <BackpackIcon size={14} /> Backpack <kbd className="border border-zinc-600 px-1 text-[10px] text-zinc-400">B</kbd>
          <span className="sr-only">{buildEntries(hud.inv, hud.bag).length} item types</span>
        </button>}
      </div>

      {!locked && !touch && !freeCursor && (
        <div className="pointer-events-auto absolute inset-0 grid cursor-pointer place-items-center bg-black/60" onClick={() => document.querySelector<HTMLCanvasElement>('.game-root canvas')?.requestPointerLock()}>
          <p className="font-horror text-3xl text-red-500">CLICK TO TAKE CONTROL</p>
        </div>
      )}
    </div>
  );
}
