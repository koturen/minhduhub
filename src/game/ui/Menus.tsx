import { useGameStore } from '../store';
import { GAME_CONFIG, keyLabel } from '../config';
import { audio, resumeGame, startGame, toMenu, volumesOf } from '../gameFlow';
import { formatTime } from './format';
import type { Quality, Settings } from '../SaveManager';

export function Title({ small }: { small?: boolean }) {
  return (
    <div className="text-center">
      <div className={`font-horror text-zinc-300 ${small ? 'text-xl' : 'text-2xl sm:text-3xl'}`}>ESCAPE FROM</div>
      <div className={`font-horror glitch whitespace-nowrap leading-none ${small ? 'text-5xl' : 'text-5xl sm:text-8xl'}`}>MINH ĐÙ</div>
    </div>
  );
}

export function MainMenu() {
  const screen = useGameStore((s) => s.screen);
  const setScreen = useGameStore((s) => s.setScreen);
  const face = useGameStore((s) => s.faceUrl);
  const stats = useGameStore((s) => s.stats);
  return (
    <div className="absolute inset-0 grid place-items-center overflow-auto bg-black p-4">
      {face && <img src={face} alt="" className="absolute inset-0 h-full w-full object-cover opacity-[0.12] blur-[2px]" />}
      <div className="vignette" /><div className="scanlines" />
      <div className="relative z-10 w-full max-w-md space-y-8">
        <Title />
        {screen === 'main' && (
          <nav aria-label="Main menu" className="space-y-3">
            <button className="menu-btn" onClick={() => void startGame()}>PLAY</button>
            <button className="menu-btn" onClick={() => setScreen('howto')}>HOW TO PLAY</button>
            <button className="menu-btn" onClick={() => setScreen('settings')}>SETTINGS</button>
            <button className="menu-btn" onClick={() => setScreen('credits')}>CREDITS</button>
            <a href="#/" className="block pt-2 text-center text-xs text-zinc-500 hover:text-zinc-300">← Back to MinhDuHub</a>
            <p className="text-center text-xs text-zinc-500">
              Wins: {stats.wins} · Deaths: {stats.deaths} · Best time: {stats.bestTime === null ? '—' : formatTime(stats.bestTime)}
            </p>
          </nav>
        )}
        {screen === 'howto' && <HowToPlay onBack={() => setScreen('main')} />}
        {screen === 'settings' && <SettingsPanel onBack={() => setScreen('main')} />}
        {screen === 'credits' && <Credits onBack={() => setScreen('main')} />}
      </div>
    </div>
  );
}

function Panel({ title, onBack, children }: { title: string; onBack: () => void; children: React.ReactNode }) {
  return (
    <section className="space-y-4 border border-red-950 bg-black/80 p-5 text-sm">
      <h2 className="font-horror text-2xl text-red-600">{title}</h2>
      {children}
      <button className="menu-btn" onClick={onBack}>BACK</button>
    </section>
  );
}

export function HowToPlay({ onBack }: { onBack: () => void }) {
  return (
    <Panel title="HOW TO PLAY" onBack={onBack}>
      <p>You are trapped in an abandoned school. Minh Du is patrolling. <b>You cannot fight back – only hide, run and solve puzzles.</b></p>
      <ul className="space-y-1 text-zinc-300">
        <li><b>WASD</b> move · <b>Mouse</b> look · <b>Shift</b> run · <b>Ctrl / C</b> crouch · <b>Space</b> jump</li>
        <li><b>E</b> interact · <b>F</b> flashlight · <b>B / Tab</b> backpack · <b>R</b> reload (battery / energy cell) · <b>M</b> minimap · <b>ESC</b> pause</li>
        <li><b>{keyLabel(GAME_CONFIG.controls.pulse)}</b> (left mouse button) fire the Electric Pulse – it only works while you are playing, not in the Backpack, puzzles, Pause or Settings.</li>
      </ul>
      <ul className="list-inside list-disc space-y-1 text-zinc-300">
        <li>Running and jumping make noise. Crouching is nearly silent.</li>
        <li>The flashlight, keys, access cards and the Electric Pulse device are scattered around the school – search for them. The flashlight drains its battery, and he spots you more easily with it on.</li>
        <li>The Electric Pulse freezes Minh Du for a short time (max {GAME_CONFIG.pulse.maxCharges} charges). A failed shot never costs a charge.</li>
        <li>As he gets closer the screen darkens, static creeps in and your heart pounds.</li>
        <li>Hide in lockers or stalls once he loses sight of you.</li>
        <li>Goal: restore power, find the student ID, 3 key fragments, the gate code and a phone, then open the gate in the Main Lobby and run.</li>
        <li>Tip: the blackboard in Classroom 1A hides a clue.</li>
      </ul>
    </Panel>
  );
}

export function Credits({ onBack }: { onBack: () => void }) {
  return (
    <Panel title="CREDITS" onBack={onBack}>
      <p>ESCAPE FROM MINH ĐÙ – a small game on MinhDuHub.</p>
      <p className="text-zinc-400">Built with React, Three.js, React Three Fiber and Zustand. The map and textures are generated in code, and the default sounds are synthesised with the Web Audio API. Your own audio files can replace them (see <code>public/assets/audio</code>).</p>
      <p className="text-zinc-400">The Minh Du image comes from the file supplied by the developer (<code>public/minhdu.png</code>).</p>
    </Panel>
  );
}

function Slider({ label, value, min = 0, max = 1, step = 0.05, multiplier, onChange }: { label: string; value: number; min?: number; max?: number; step?: number; multiplier?: boolean; onChange: (v: number) => void }) {
  return (
    <label className="flex items-center justify-between gap-3">
      <span>{label}</span>
      <span className="flex items-center gap-2">
        <input type="range" min={min} max={max} step={step} value={value} className="w-32 accent-red-600 sm:w-40" onChange={(e) => onChange(Number(e.target.value))} />
        <span className="w-10 text-right text-xs tabular-nums text-zinc-400">{multiplier ? `${value.toFixed(1)}×` : `${Math.round((value / max) * 100)}%`}</span>
      </span>
    </label>
  );
}
function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center justify-between gap-3">
      <span>{label}</span>
      <input type="checkbox" checked={checked} className="h-5 w-5 accent-red-600" onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

export function SettingsPanel({ onBack }: { onBack: () => void }) {
  const settings = useGameStore((s) => s.settings);
  const setStore = useGameStore((s) => s.setSettings);
  const set = (patch: Partial<Settings>) => {
    setStore(patch);
    if ('volume' in patch || 'musicVolume' in patch || 'sfxVolume' in patch) audio.setVolumes(volumesOf({ ...settings, ...patch }));
  };
  return (
    <Panel title="SETTINGS" onBack={onBack}>
      <div className="max-h-[55vh] space-y-3 overflow-y-auto pr-1">
        <h3 className="text-xs uppercase tracking-widest text-zinc-500">Audio</h3>
        <Slider label="Master Volume" value={settings.volume} onChange={(v) => set({ volume: v })} />
        <Slider label="Music Volume" value={settings.musicVolume} onChange={(v) => set({ musicVolume: v })} />
        <Slider label="Sound Effects Volume" value={settings.sfxVolume} onChange={(v) => set({ sfxVolume: v })} />
        <h3 className="pt-2 text-xs uppercase tracking-widest text-zinc-500">Controls & effects</h3>
        <Slider label="Mouse Sensitivity" value={settings.sensitivity} min={0.4} max={2.5} step={0.1} multiplier onChange={(v) => set({ sensitivity: v })} />
        <Toggle label="Camera Shake" checked={settings.cameraShake} onChange={(v) => set({ cameraShake: v })} />
        <Toggle label="Screen Effects (vignette, static, red tint)" checked={settings.screenEffects} onChange={(v) => set({ screenEffects: v })} />
        <Toggle label="Heartbeat indicator" checked={settings.heartbeat} onChange={(v) => set({ heartbeat: v })} />
        <Toggle label="Jump scare" checked={settings.jumpscare} onChange={(v) => set({ jumpscare: v })} />
        <Toggle label="Minimap" checked={settings.minimap} onChange={(v) => set({ minimap: v })} />
        <h3 className="pt-2 text-xs uppercase tracking-widest text-zinc-500">Graphics</h3>
        <div className="flex items-center justify-between gap-3">
          <span>Quality</span>
          <div className="flex gap-1">
            {(['low', 'medium', 'high'] as Quality[]).map((q) => (
              <button key={q} aria-pressed={settings.quality === q} onClick={() => set({ quality: q })}
                className={`border px-3 py-1 uppercase ${settings.quality === q ? 'border-red-500 bg-red-900' : 'border-zinc-700'}`}>{q}</button>
            ))}
          </div>
        </div>
        <Slider label="Brightness" value={settings.brightness} min={0.6} max={2} step={0.1} multiplier onChange={(v) => set({ brightness: v })} />
      </div>
    </Panel>
  );
}

export function PauseMenu() {
  const screen = useGameStore((s) => s.screen);
  const setScreen = useGameStore((s) => s.setScreen);
  return (
    <div className="absolute inset-0 z-30 grid place-items-center bg-black/80 p-4">
      <div className="w-full max-w-sm space-y-6">
        <h2 className="font-horror text-center text-5xl text-red-600">PAUSED</h2>
        {screen === 'settings' ? <SettingsPanel onBack={() => setScreen('main')} /> : (
          <nav aria-label="Pause menu" className="space-y-3">
            <button className="menu-btn" onClick={resumeGame}>RESUME</button>
            <button className="menu-btn" onClick={() => void startGame()}>RESTART</button>
            <button className="menu-btn" onClick={() => setScreen('settings')}>SETTINGS</button>
            <button className="menu-btn" onClick={toMenu}>MAIN MENU</button>
          </nav>
        )}
      </div>
    </div>
  );
}

export function Loading() {
  const { p, label } = useGameStore((s) => s.loading);
  return (
    <div className="absolute inset-0 z-40 grid place-items-center bg-black p-6">
      <div className="w-full max-w-sm space-y-4 text-center">
        <Title small />
        <div className="h-2 overflow-hidden border border-red-950 bg-zinc-950" role="progressbar" aria-valuenow={Math.round(p * 100)} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full bg-red-700 transition-[width] duration-300" style={{ width: `${p * 100}%` }} />
        </div>
        <p className="text-sm text-zinc-400">{label}</p>
      </div>
    </div>
  );
}
