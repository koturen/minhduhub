import { useGameStore } from '../store';
import { startGame, toMenu } from '../gameFlow';
import { formatTime } from './format';
import { Title } from './Menus';

export function Jumpscare() {
  const face = useGameStore((s) => s.faceUrl);
  return (
    <div className="pointer-events-none absolute inset-0 z-50 overflow-hidden bg-black">
      {face && <div className="absolute inset-0 grid place-items-center"><img src={face} alt="" className="jump-face h-[95vh] w-auto max-w-[98vw] object-contain" /></div>}
      <div className="flash-red absolute inset-0" />
    </div>
  );
}

export function GameOver() {
  const stats = useGameStore((s) => s.stats);
  return (
    <div className="absolute inset-0 z-40 grid place-items-center bg-red-950/85 p-4">
      <div className="w-full max-w-sm space-y-6 text-center">
        <h2 className="font-horror glitch text-6xl sm:text-7xl">GAME OVER</h2>
        <p className="text-zinc-300">Minh Đù đã bắt được bạn.</p>
        <nav className="space-y-3" aria-label="Sau khi thua">
          <button className="menu-btn" onClick={() => void startGame()}>THỬ LẠI</button>
          <button className="menu-btn" onClick={toMenu}>MENU CHÍNH</button>
        </nav>
        <p className="text-xs text-zinc-400">Số lần thua: {stats.deaths}</p>
      </div>
    </div>
  );
}

export function WinScreen() {
  const summary = useGameStore((s) => s.summary);
  return (
    <div className="absolute inset-0 z-40 grid place-items-center bg-black/90 p-4">
      <div className="w-full max-w-sm space-y-6 text-center">
        <Title small />
        <h2 className="font-horror text-5xl text-green-500">TRỐN THOÁT THÀNH CÔNG</h2>
        {summary && (
          <dl className="grid grid-cols-2 gap-2 border border-green-900 p-4 text-left text-sm">
            <dt className="text-zinc-400">Thời gian</dt><dd className="text-right font-bold">{formatTime(summary.time)}{summary.best ? ' 🏆 kỷ lục mới' : ''}</dd>
            <dt className="text-zinc-400">Vật phẩm thu thập</dt><dd className="text-right font-bold">{summary.items}/7</dd>
            <dt className="text-zinc-400">Số lần bị phát hiện</dt><dd className="text-right font-bold">{summary.detected}</dd>
          </dl>
        )}
        <nav className="space-y-3" aria-label="Sau khi thắng">
          <button className="menu-btn" onClick={() => void startGame()}>PLAY AGAIN</button>
          <button className="menu-btn" onClick={toMenu}>MENU CHÍNH</button>
        </nav>
      </div>
    </div>
  );
}
