import { useRef } from 'react';
import { BatteryCharging, Flashlight, Hand, Package, Pause, PersonStanding, Radio, Zap } from 'lucide-react';
import { GAME_CONFIG } from '../config';
import { pauseGame } from '../gameFlow';
import { input } from '../input';
import { useGameStore } from '../store';

function Joystick() {
  const base = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLDivElement>(null);
  const id = useRef<number | null>(null);
  const move = (e: React.PointerEvent) => {
    if (id.current !== e.pointerId || !base.current || !knob.current) return;
    const r = base.current.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const max = r.width / 2, len = Math.hypot(dx, dy);
    if (len > max) { dx = (dx / len) * max; dy = (dy / len) * max; }
    knob.current.style.transform = `translate(${dx}px, ${dy}px)`;
    input.moveX = dx / max; input.moveY = -dy / max;
  };
  const end = (e: React.PointerEvent) => {
    if (id.current !== e.pointerId) return;
    id.current = null; input.moveX = 0; input.moveY = 0;
    if (knob.current) knob.current.style.transform = 'translate(0,0)';
  };
  return (
    <div ref={base} className="pointer-events-auto absolute bottom-6 left-6 h-32 w-32 rounded-full border border-red-900/70 bg-black/40" style={{ touchAction: 'none' }}
      onPointerDown={(e) => { id.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); move(e); }} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
      <div ref={knob} className="absolute left-1/2 top-1/2 -ml-6 -mt-6 h-12 w-12 rounded-full bg-red-800/80" />
    </div>
  );
}

function LookPad() {
  const id = useRef<number | null>(null);
  const last = useRef({ x: 0, y: 0 });
  return (
    <div className="pointer-events-auto absolute inset-y-0 right-0 w-1/2" style={{ touchAction: 'none' }}
      onPointerDown={(e) => { id.current = e.pointerId; last.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId); }}
      onPointerMove={(e) => { if (id.current !== e.pointerId) return; input.lookX += (e.clientX - last.current.x) * 1.6; input.lookY += (e.clientY - last.current.y) * 1.6; last.current = { x: e.clientX, y: e.clientY }; }}
      onPointerUp={() => { id.current = null; }} onPointerCancel={() => { id.current = null; }} />
  );
}

export default function TouchControls() {
  const crouch = useGameStore((s) => s.hud.crouch);
  const btn = 'pointer-events-auto grid h-14 w-14 place-items-center rounded-full border border-red-900 bg-black/60 text-zinc-200 active:bg-red-900';
  return (
    <div className="absolute inset-0 z-20">
      <LookPad />
      <Joystick />
      <button className="pointer-events-auto absolute left-1/2 top-3 grid h-10 w-10 -translate-x-1/2 place-items-center rounded-full border border-zinc-700 bg-black/60" aria-label="Tạm dừng" onClick={pauseGame}><Pause size={18} /></button>
      <div className="pointer-events-none absolute bottom-24 right-4 flex flex-col items-end gap-3">
        <button className={btn} aria-label="Tương tác" onPointerDown={() => input.pressed.add('KeyE')}><Hand /></button>
        <div className="flex gap-3">
          <button className={btn} aria-label="Xung điện" onPointerDown={() => input.pressed.add(GAME_CONFIG.controls.pulse)}><Radio /></button>
          <button className={btn} aria-label="Nạp pin" onPointerDown={() => input.pressed.add(GAME_CONFIG.controls.reload)}><BatteryCharging /></button>
          <button className={btn} aria-label="Ba lô" onPointerDown={() => input.pressed.add(GAME_CONFIG.controls.backpack)}><Package /></button>
        </div>
        <div className="flex gap-3">
          <button className={btn} aria-label="Đèn pin" onPointerDown={() => input.pressed.add('KeyF')}><Flashlight /></button>
          <button className={`${btn} ${crouch ? '!bg-red-900' : ''}`} aria-label="Khom" aria-pressed={crouch} onPointerDown={() => { input.touchCrouch = !input.touchCrouch; }}><PersonStanding /></button>
          <button className={btn} aria-label="Chạy (giữ)" onPointerDown={() => { input.touchRun = true; }} onPointerUp={() => { input.touchRun = false; }} onPointerLeave={() => { input.touchRun = false; }} onPointerCancel={() => { input.touchRun = false; }}><Zap /></button>
        </div>
      </div>
    </div>
  );
}
