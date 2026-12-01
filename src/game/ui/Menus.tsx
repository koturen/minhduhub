import { GAME_CONFIG, keyLabel } from '../config';
import { useGameStore } from '../store';
import { audio, resumeGame, startGame, toMenu } from '../gameFlow';
import { formatTime } from './format';
import type { Quality } from '../SaveManager';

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
          <nav aria-label="Menu chính" className="space-y-3">
            <button className="menu-btn" onClick={() => void startGame()}>CHƠI</button>
            <button className="menu-btn" onClick={() => setScreen('howto')}>CÁCH CHƠI</button>
            <button className="menu-btn" onClick={() => setScreen('settings')}>CÀI ĐẶT</button>
            <button className="menu-btn" onClick={() => setScreen('credits')}>CREDITS</button>
            <a href="#/" className="block pt-2 text-center text-xs text-zinc-500 hover:text-zinc-300">← Về MinhDuHub</a>
            <p className="text-center text-xs text-zinc-500">
              Thắng: {stats.wins} · Thua: {stats.deaths} · Kỷ lục: {stats.bestTime === null ? '—' : formatTime(stats.bestTime)}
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
    <Panel title="CÁCH CHƠI" onBack={onBack}>
      <p>Bạn bị kẹt trong ngôi trường bỏ hoang. Minh Đù đang tuần tra. <b>Không thể đánh trả – chỉ có thể trốn và chạy.</b></p>
      <ul className="space-y-1 text-zinc-300">
        <li><b>WASD</b> di chuyển · <b>Chuột</b> nhìn · <b>Shift</b> chạy · <b>Ctrl / C</b> khom</li>
        <li><b>E</b> tương tác (nhặt, mở cửa, trốn tủ) · <b>F</b> đèn pin · <b>M</b> bản đồ · <b>ESC</b> tạm dừng</li>
        <li><b>{keyLabel(GAME_CONFIG.controls.pulse)}</b> (chuột trái) Xung điện · <b>R</b> nạp pin / pin năng lượng · <b>Tab</b> ba lô</li>
      </ul>
      <ul className="list-inside list-disc space-y-1 text-zinc-300">
        <li>Chạy gây tiếng ồn và tốn thể lực. Đi khom thì gần như im lặng.</li>
        <li>Đèn pin, chìa khóa, thẻ truy cập và Thiết bị Xung điện nằm rải rác khắp trường – hãy lục lọi. Xung điện làm Minh Đù bất động một lúc (tối đa 3 lần sạc).</li>
        <li>Đèn pin có hạn. Hắn dễ thấy bạn hơn khi bật đèn.</li>
        <li>Trốn trong tủ hoặc buồng vệ sinh khi hắn mất dấu bạn.</li>
        <li>Mục tiêu: khôi phục điện, tìm thẻ học sinh, 3 mảnh chìa khóa, mật mã, điện thoại – rồi mở cổng ở Sảnh chính và chạy ra ngoài.</li>
        <li>Mẹo: bảng đen ở phòng học 1A giấu một manh mối.</li>
      </ul>
    </Panel>
  );
}

export function Credits({ onBack }: { onBack: () => void }) {
  return (
    <Panel title="CREDITS" onBack={onBack}>
      <p>ESCAPE FROM MINH ĐÙ – một trò chơi nhỏ trên MinhDuHub.</p>
      <p className="text-zinc-400">Dựng bằng React, Three.js, React Three Fiber và Zustand. Toàn bộ âm thanh được tổng hợp bằng Web Audio API; bản đồ và texture được tạo bằng mã – không dùng asset bên ngoài.</p>
      <p className="text-zinc-400">Hình ảnh nhân vật Minh Đù lấy từ tệp ảnh do nhà phát triển cung cấp (<code>public/minhdu.png</code>).</p>
    </Panel>
  );
}

export function SettingsPanel({ onBack }: { onBack: () => void }) {
  const settings = useGameStore((s) => s.settings);
  const set = useGameStore((s) => s.setSettings);
  const row = 'flex items-center justify-between gap-3';
  return (
    <Panel title="CÀI ĐẶT" onBack={onBack}>
      <div className={row}>
        <span>Đồ họa</span>
        <div className="flex gap-1">
          {(['low', 'medium', 'high'] as Quality[]).map((q) => (
            <button key={q} aria-pressed={settings.quality === q} onClick={() => set({ quality: q })}
              className={`border px-3 py-1 uppercase ${settings.quality === q ? 'border-red-500 bg-red-900' : 'border-zinc-700'}`}>{q}</button>
          ))}
        </div>
      </div>
      <label className={row}>Âm lượng
        <input type="range" min={0} max={1} step={0.05} value={settings.volume} className="accent-red-600"
          onChange={(e) => { const v = Number(e.target.value); set({ volume: v }); audio.setVolume(v); }} />
      </label>
      <label className={row}>Độ nhạy chuột
        <input type="range" min={0.4} max={2.5} step={0.1} value={settings.sensitivity} className="accent-red-600" onChange={(e) => set({ sensitivity: Number(e.target.value) })} />
      </label>
      <label className={row}>Độ sáng
        <input type="range" min={0.6} max={2} step={0.1} value={settings.brightness} className="accent-red-600" onChange={(e) => set({ brightness: Number(e.target.value) })} />
      </label>
      <label className={row}>Jumpscare
        <input type="checkbox" checked={settings.jumpscare} className="h-5 w-5 accent-red-600" onChange={(e) => set({ jumpscare: e.target.checked })} />
      </label>
      <label className={row}>Bản đồ nhỏ
        <input type="checkbox" checked={settings.minimap} className="h-5 w-5 accent-red-600" onChange={(e) => set({ minimap: e.target.checked })} />
      </label>
    </Panel>
  );
}

export function PauseMenu() {
  const screen = useGameStore((s) => s.screen);
  const setScreen = useGameStore((s) => s.setScreen);
  return (
    <div className="absolute inset-0 z-30 grid place-items-center bg-black/80 p-4">
      <div className="w-full max-w-sm space-y-6">
        <h2 className="font-horror text-center text-5xl text-red-600">TẠM DỪNG</h2>
        {screen === 'settings' ? <SettingsPanel onBack={() => setScreen('main')} /> : (
          <nav aria-label="Menu tạm dừng" className="space-y-3">
            <button className="menu-btn" onClick={resumeGame}>TIẾP TỤC</button>
            <button className="menu-btn" onClick={() => void startGame()}>CHƠI LẠI</button>
            <button className="menu-btn" onClick={() => setScreen('settings')}>CÀI ĐẶT</button>
            <button className="menu-btn" onClick={toMenu}>MENU CHÍNH</button>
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
