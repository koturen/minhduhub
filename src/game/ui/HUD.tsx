import { useEffect, useRef } from 'react';
import { Battery, CreditCard, Eye, EyeOff, Flashlight, Hash, Key, Smartphone, Volume2, Zap } from 'lucide-react';
import { CELL, MAP_H, MAP_W } from '../constants';
import { getEngine } from '../engineRef';
import type { ItemId } from '../InventorySystem';
import { useGameStore } from '../store';
import { BackpackPanel, BagRow, PulseFlash, PulseHud } from './BackpackUI';
import { formatTime } from './format';

function Bar({ value, color, icon, label }: { value: number; color: string; icon: React.ReactNode; label: string }) {
  return (
    <div className="flex items-center gap-2" role="meter" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
      <span className="w-5 text-zinc-300">{icon}</span>
      <div className="h-2.5 w-32 border border-zinc-700 bg-black/70 sm:w-40"><div className={`h-full ${color} transition-[width] duration-100`} style={{ width: `${value}%` }} /></div>
    </div>
  );
}

const SLOTS: { id: ItemId; icon: React.ReactNode; label: string }[] = [
  { id: 'key1', icon: <Key size={18} />, label: 'Chìa khóa 1' },
  { id: 'key2', icon: <Key size={18} />, label: 'Chìa khóa 2' },
  { id: 'key3', icon: <Key size={18} />, label: 'Chìa khóa 3' },
  { id: 'fuse', icon: <Zap size={18} />, label: 'Cầu chì' },
  { id: 'idcard', icon: <CreditCard size={18} />, label: 'Thẻ học sinh' },
  { id: 'code', icon: <Hash size={18} />, label: 'Mật mã' },
  { id: 'phone', icon: <Smartphone size={18} />, label: 'Điện thoại' },
];

function Inventory() {
  const inv = useGameStore((s) => s.hud.inv);
  return (
    <ul className="flex gap-1" aria-label="Túi đồ">
      {SLOTS.map((s) => (
        <li key={s.id} className="slot" data-s={inv[s.id]} title={`${s.label}: ${inv[s.id] === 'missing' ? 'chưa có' : inv[s.id] === 'used' ? 'đã dùng' : 'đang giữ'}`}>
          {s.icon}<span className="sr-only">{s.label}</span>
        </li>
      ))}
    </ul>
  );
}

function Minimap() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const S = 4;
    const draw = () => {
      const e = getEngine(); const c = ref.current; const g = c?.getContext('2d');
      if (!e || !c || !g) return;
      g.clearRect(0, 0, c.width, c.height);
      g.fillStyle = 'rgba(0,0,0,.7)'; g.fillRect(0, 0, c.width, c.height);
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
  return <canvas ref={ref} width={MAP_W * 4} height={MAP_H * 4} className="hud-panel h-auto w-32 sm:w-44" aria-label="Bản đồ nhỏ" role="img" />;
}

export default function HUD() {
  const hud = useGameStore((s) => s.hud);
  const toasts = useGameStore((s) => s.toasts);
  const banner = useGameStore((s) => s.banner);
  const minimap = useGameStore((s) => s.settings.minimap);
  const puzzle = useGameStore((s) => s.puzzle);
  const locked = useGameStore((s) => s.locked);
  const touch = useGameStore((s) => s.isTouch);

  return (
    <div className="pointer-events-none absolute inset-0 z-20 text-sm">
      <div className="vignette" />
      <PulseFlash />
      {hud.hunted === 2 && <div className="threat" />}
      {hud.hidden && (
        <div className="absolute inset-0" style={{ background: 'linear-gradient(to bottom, rgba(0,0,0,.96) 0 42%, rgba(0,0,0,.25) 42% 58%, rgba(0,0,0,.96) 58% 100%)' }} />
      )}
      {hud.hidden && <p className="absolute inset-x-0 bottom-28 text-center text-zinc-300">Bạn đang trốn… nín thở. [E] để ra</p>}

      {/* top left: objective */}
      <div className="hud-panel absolute left-3 top-3 max-w-[16rem] p-3 sm:max-w-xs">
        <p className="font-horror text-xs tracking-widest text-red-500">CHAPTER {hud.chapter} · MỤC TIÊU</p>
        <p className="mt-1 text-zinc-100">{hud.objective}</p>
        {hud.notes.length > 0 && <ul className="mt-2 border-t border-red-950 pt-2 text-xs text-amber-300">{hud.notes.map((n) => <li key={n}>📝 {n}</li>)}</ul>}
      </div>

      {/* top right: minimap + info */}
      <div className="absolute right-3 top-3 flex flex-col items-end gap-2">
        {minimap && <div className={touch ? 'w-20' : ''}><Minimap /></div>}
        {!touch && <p className="hud-panel px-2 py-1 text-xs text-zinc-300">{hud.room} · {formatTime(hud.time)}</p>}
        {hud.aiDisabled > 0 && <p className="hud-panel flex items-center gap-1 border-cyan-500/70 px-2 py-1 text-xs text-cyan-300" role="status"><Zap size={14} />MINH ĐÙ BỊ VÔ HIỆU HÓA · {hud.aiDisabled}s</p>}
        <p className={`hud-panel flex items-center gap-1 px-2 py-1 text-xs ${hud.hunted === 2 ? 'text-red-400' : hud.hunted === 1 ? 'text-amber-400' : 'text-zinc-400'}`}>
          {hud.hunted === 0 ? <EyeOff size={14} /> : <Eye size={14} />}
          {hud.hunted === 2 ? 'ĐANG BỊ TRUY ĐUỔI' : hud.hunted === 1 ? 'Hắn nghi ngờ…' : 'An toàn'}
        </p>
        {!hud.power && !touch && <p className="hud-panel flex items-center gap-1 px-2 py-1 text-xs text-red-400"><Zap size={14} />Mất điện</p>}
      </div>

      {/* crosshair */}
      {!puzzle && <div className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/70" />}

      {/* banner */}
      {banner && (
        <div className="absolute inset-x-0 top-[22%] px-4 text-center">
          <p className="font-horror glitch text-3xl sm:text-5xl">{banner.title}</p>
          <p className="mt-2 text-zinc-200">{banner.sub}</p>
        </div>
      )}

      {/* prompt + toasts */}
      <div className="absolute inset-x-0 bottom-32 flex flex-col items-center gap-1 px-4 text-center sm:bottom-28">
        {toasts.map((t) => <p key={t.id} role="status" className="hud-panel px-3 py-1 text-zinc-100">{t.text}</p>)}
        {hud.prompt && !puzzle && <p className="border border-amber-500/70 bg-black/70 px-3 py-1 font-bold text-amber-300">{hud.prompt}</p>}
      </div>

      {/* bottom left: bars */}
      <div className={`hud-panel absolute bottom-3 space-y-1.5 p-2 sm:p-3 ${touch ? 'left-44' : 'left-3'}`}>
        <Bar value={hud.stamina} color="bg-zinc-300" icon={<span aria-hidden>⚡</span>} label="Thể lực" />
        {hud.hasFlashlight && <Bar value={hud.battery} color={hud.battery < 20 ? 'bg-red-600' : 'bg-yellow-500'} icon={hud.flashlight ? <Flashlight size={16} className="text-yellow-400" /> : <Battery size={16} />} label="Pin đèn pin" />}
        <Bar value={hud.noise} color="bg-red-700" icon={<Volume2 size={16} />} label="Tiếng ồn" />
      </div>

      {/* bottom right: inventory */}
      <div className="absolute bottom-3 right-3 flex max-w-[60%] flex-col items-end gap-1.5">
        <PulseHud />
        <div className="hud-panel p-2"><BagRow /><div className={hud.bag.length ? 'mt-1' : ''}><Inventory /></div></div>
      </div>
      <BackpackPanel />

      {!locked && !touch && !puzzle && (
        <div className="pointer-events-auto absolute inset-0 grid cursor-pointer place-items-center bg-black/60" onClick={() => document.querySelector<HTMLCanvasElement>('.game-root canvas')?.requestPointerLock()}>
          <p className="font-horror text-3xl text-red-500">CLICK ĐỂ ĐIỀU KHIỂN</p>
        </div>
      )}
    </div>
  );
}
