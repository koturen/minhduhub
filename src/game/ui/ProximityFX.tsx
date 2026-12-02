import { useEffect, useRef } from 'react';
import { getEngine } from '../engineRef';
import { useGameStore } from '../store';

/**
 * Distance-based screen effects. Every value is read each frame from engine.proximity
 * (computed from the real player <-> Minh Du distance), and applied straight to the DOM for smoothness.
 * Nothing here is random on its own: glitch bars only appear with a probability scaled by the proximity level.
 */
export default function ProximityFX() {
  const enabled = useGameStore((s) => s.settings.screenEffects);
  const vignette = useRef<HTMLDivElement>(null);
  const tint = useRef<HTMLDivElement>(null);
  const noise = useRef<HTMLCanvasElement>(null);
  const bars = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    if (!enabled) return;
    let raf = 0, last = 0;
    const cv = noise.current; const g = cv?.getContext('2d');
    const img = g && cv ? g.createImageData(cv.width, cv.height) : null;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const p = getEngine()?.proximity;
      if (!p) return;
      if (vignette.current) vignette.current.style.opacity = String(p.vignette);
      if (tint.current) tint.current.style.opacity = String(p.tint * 0.28);
      if (now - last < 80) return; // static / glitch refresh at ~12 fps
      last = now;
      if (cv && g && img) {
        if (p.noise > 0.02) {
          const d = img.data;
          for (let i = 0; i < d.length; i += 4) { const v = Math.random() * 255; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
          g.putImageData(img, 0, 0);
          cv.style.opacity = String(p.noise * 0.22);
        } else cv.style.opacity = '0';
      }
      bars.current.forEach((b) => {
        if (!b) return;
        if (p.glitch > 0.02 && Math.random() < p.glitch * 0.5) {
          b.style.opacity = String(0.1 + p.glitch * 0.35);
          b.style.top = `${Math.random() * 100}%`;
          b.style.height = `${2 + Math.random() * (4 + p.glitch * 14)}px`;
          b.style.transform = `translateX(${(Math.random() - 0.5) * 30 * p.glitch}px)`;
        } else b.style.opacity = '0';
      });
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [enabled]);

  if (!enabled) return null;
  return (
    <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden" aria-hidden="true">
      <div ref={tint} className="absolute inset-0" style={{ background: 'rgb(110,0,0)', opacity: 0 }} />
      <canvas ref={noise} width={96} height={54} className="absolute inset-0 h-full w-full" style={{ imageRendering: 'pixelated', opacity: 0, mixBlendMode: 'screen' }} />
      <div ref={vignette} className="absolute inset-0" style={{ opacity: 0, background: 'radial-gradient(ellipse at center, rgba(0,0,0,0) 36%, rgba(30,0,0,.55) 68%, rgba(12,0,0,.97) 100%)' }} />
      {[0, 1, 2].map((i) => <div key={i} ref={(el) => { bars.current[i] = el; }} className="absolute left-0 w-full" style={{ opacity: 0, background: i === 1 ? 'rgba(220,38,38,.8)' : 'rgba(255,255,255,.7)' }} />)}
    </div>
  );
}
