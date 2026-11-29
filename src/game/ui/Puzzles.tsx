import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { getEngine } from '../engineRef';
import { RIDDLES } from '../GameEngine';
import { requestLock } from '../gameFlow';
import { useGameStore } from '../store';

function Modal({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="pointer-events-auto absolute inset-0 z-30 grid place-items-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="w-full max-w-sm space-y-4 border border-red-900 bg-zinc-950/95 p-5 text-sm shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 className="font-horror text-xl text-red-500">{title}</h2>
          <button className="border border-zinc-700 p-1 hover:border-red-500" onClick={onClose} aria-label="Đóng"><X size={18} /></button>
        </div>
        {children}
        <p className="text-xs text-zinc-500">Hắn vẫn đang tuần tra khi bạn làm việc này…</p>
      </div>
    </div>
  );
}

function Keypad({ length, onSubmit, error, label = 'Nhập' }: { length: number; onSubmit: (v: string) => void; error?: string; label?: string }) {
  const [v, setV] = useState('');
  const press = (d: string) => setV((x) => (x.length < length ? x + d : x));
  return (
    <div className="space-y-3">
      <div className="border border-zinc-700 bg-black p-3 text-center font-mono text-3xl tracking-[0.5em]" aria-live="polite">{v.padEnd(length, '•')}</div>
      {error && <p role="alert" className="text-center text-red-400">{error}</p>}
      <div className="grid grid-cols-3 gap-2">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => <button key={d} className="menu-btn !p-2 !tracking-normal" onClick={() => press(d)}>{d}</button>)}
        <button className="menu-btn !p-2 !tracking-normal" onClick={() => setV('')} aria-label="Xóa hết">C</button>
        <button className="menu-btn !p-2 !tracking-normal" onClick={() => press('0')}>0</button>
        <button className="menu-btn !bg-red-900 !p-2 !tracking-normal" disabled={v.length !== length} onClick={() => onSubmit(v)} aria-label={label}><Check className="mx-auto" size={18} /></button>
      </div>
    </div>
  );
}

function Board() {
  const e = getEngine();
  return <p className="border border-zinc-700 bg-emerald-950/60 p-4 font-mono text-emerald-100">“Hôm nay học bài: SỐ <b className="text-xl text-white">{e?.codes.drawer}</b>.<br />Ai không nhớ sẽ bị gọi lên bảng.”<br /><span className="text-xs text-emerald-300">— Minh Đù (viết sai chính tả 3 chỗ)</span></p>;
}

function Drawer() {
  const [err, setErr] = useState('');
  return <Keypad length={3} error={err} label="Mở tủ" onSubmit={(v) => { if (!getEngine()?.submitDrawer(v)) setErr('Sai mật khẩu!'); }} />;
}

function Riddle() {
  const e = getEngine();
  const r = RIDDLES[e?.riddleIdx ?? 0];
  const [err, setErr] = useState('');
  return (
    <div className="space-y-3">
      <p className="text-zinc-200">Cuốn sách cổ chỉ mở khi bạn trả lời đúng:</p>
      <p className="border border-zinc-700 bg-black p-3 font-bold">{r.q}</p>
      {err && <p role="alert" className="text-red-400">{err}</p>}
      <div className="grid gap-2">
        {r.a.map((a, i) => <button key={a} className="menu-btn !tracking-normal" onClick={() => { if (!e?.answerRiddle(i)) setErr('Sai rồi! Chờ vài giây rồi thử lại.'); }}>{a}</button>)}
      </div>
    </div>
  );
}

function Terminal() {
  const e = getEngine();
  return (
    <div className="space-y-3">
      <pre className="overflow-auto border border-emerald-900 bg-black p-3 font-mono text-xs text-emerald-400">{`> ĐĂNG NHẬP: thẻ học sinh ... OK\n> TRUY CẬP: cổng_chính.cfg\n> MÃ MỞ CỔNG: ${e?.codes.gate}\n> CẢNH BÁO: ai đó đang ở gần`}</pre>
      <button className="menu-btn" onClick={() => e?.confirmTerminal()}>GHI NHỚ MÃ</button>
    </div>
  );
}

function Gate() {
  const e = getEngine();
  const [err, setErr] = useState('');
  const inv = e?.inv;
  const rows: [string, boolean][] = [
    [`Mảnh chìa khóa (${inv?.keys() ?? 0}/3)`, (inv?.keys() ?? 0) === 3],
    ['Điện (cầu chì đã lắp)', Boolean(e?.power)],
    ['Điện thoại để gọi cứu hộ', Boolean(inv?.has('phone'))],
    ['Mật mã (nhập bên dưới)', Boolean(inv?.has('code'))],
  ];
  return (
    <div className="space-y-3">
      <ul className="space-y-1">{rows.map(([t, ok]) => <li key={t} className={ok ? 'text-green-400' : 'text-zinc-400'}>{ok ? '✔' : '✖'} {t}</li>)}</ul>
      <Keypad length={4} error={err} label="Mở cổng" onSubmit={(v) => setErr(e?.tryGate(v) ?? '')} />
    </div>
  );
}

const TITLES = { board: 'BẢNG ĐEN', drawer: 'TỦ HỒ SƠ', riddle: 'CUỐN SÁCH CỔ', terminal: 'MÁY TÍNH', gate: 'CỔNG THOÁT HIỂM' } as const;

export default function PuzzleModal() {
  const puzzle = useGameStore((s) => s.puzzle);
  if (!puzzle) return null;
  const close = () => { getEngine()?.closePuzzle(); requestLock(); };
  return (
    <Modal title={TITLES[puzzle.kind]} onClose={close}>
      {puzzle.kind === 'board' && <Board />}
      {puzzle.kind === 'drawer' && <Drawer />}
      {puzzle.kind === 'riddle' && <Riddle />}
      {puzzle.kind === 'terminal' && <Terminal />}
      {puzzle.kind === 'gate' && <Gate />}
    </Modal>
  );
}
