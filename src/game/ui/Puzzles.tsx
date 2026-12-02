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
          <button className="border border-zinc-700 p-1 hover:border-red-500" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        {children}
        <p className="text-xs text-zinc-500">He is still out there while you do this…</p>
      </div>
    </div>
  );
}

function Keypad({ length, onSubmit, error, label = 'Enter' }: { length: number; onSubmit: (v: string) => void; error?: string; label?: string }) {
  const [v, setV] = useState('');
  const press = (d: string) => setV((x) => (x.length < length ? x + d : x));
  return (
    <div className="space-y-3">
      <div className="border border-zinc-700 bg-black p-3 text-center font-mono text-3xl tracking-[0.5em]" aria-live="polite">{v.padEnd(length, '•')}</div>
      {error && <p role="alert" className="text-center text-red-400">{error}</p>}
      <div className="grid grid-cols-3 gap-2">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => <button key={d} className="menu-btn !p-2 !tracking-normal" onClick={() => press(d)}>{d}</button>)}
        <button className="menu-btn !p-2 !tracking-normal" onClick={() => setV('')} aria-label="Clear">C</button>
        <button className="menu-btn !p-2 !tracking-normal" onClick={() => press('0')}>0</button>
        <button className="menu-btn !bg-red-900 !p-2 !tracking-normal" disabled={v.length !== length} onClick={() => onSubmit(v)} aria-label={label}><Check className="mx-auto" size={18} /></button>
      </div>
    </div>
  );
}

function Board() {
  const e = getEngine();
  return <p className="border border-zinc-700 bg-emerald-950/60 p-4 font-mono text-emerald-100">“Today's lesson: NUMBER <b className="text-xl text-white">{e?.codes.drawer}</b>.<br />Anyone who forgets it gets called to the board.”<br /><span className="text-xs text-emerald-300">— Minh Du (3 spelling mistakes)</span></p>;
}

function Drawer() {
  const [err, setErr] = useState('');
  return <Keypad length={3} error={err} label="Open" onSubmit={(v) => { if (!getEngine()?.submitDrawer(v)) setErr('Wrong code!'); }} />;
}

function Riddle() {
  const e = getEngine();
  const r = RIDDLES[e?.riddleIdx ?? 0];
  const [err, setErr] = useState('');
  return (
    <div className="space-y-3">
      <p className="text-zinc-200">The old book only opens if you answer correctly:</p>
      <p className="border border-zinc-700 bg-black p-3 font-bold">{r.q}</p>
      {err && <p role="alert" className="text-red-400">{err}</p>}
      <div className="grid gap-2">
        {r.a.map((a, i) => <button key={a} className="menu-btn !tracking-normal" onClick={() => { if (!e?.answerRiddle(i)) setErr('Wrong! Wait a few seconds and try again.'); }}>{a}</button>)}
      </div>
    </div>
  );
}

function Terminal() {
  const e = getEngine();
  return (
    <div className="space-y-3">
      <pre className="overflow-auto border border-emerald-900 bg-black p-3 font-mono text-xs text-emerald-400">{`> LOGIN: student ID card ... OK\n> OPEN: main_gate.cfg\n> GATE CODE: ${e?.codes.gate}\n> WARNING: someone is nearby`}</pre>
      <button className="menu-btn" onClick={() => e?.confirmTerminal()}>MEMORISE CODE</button>
    </div>
  );
}

function Gate() {
  const e = getEngine();
  const [err, setErr] = useState('');
  const inv = e?.inv;
  const rows: [string, boolean][] = [
    [`Key fragments (${inv?.keys() ?? 0}/3)`, (inv?.keys() ?? 0) === 3],
    ['Power (fuse installed)', Boolean(e?.power)],
    ['Phone to call for rescue', Boolean(inv?.has('phone'))],
    ['Gate code (type it below)', Boolean(inv?.has('code'))],
  ];
  return (
    <div className="space-y-3">
      <ul className="space-y-1">{rows.map(([t, ok]) => <li key={t} className={ok ? 'text-green-400' : 'text-zinc-400'}>{ok ? '✔' : '✖'} {t}</li>)}</ul>
      <Keypad length={4} error={err} label="Open gate" onSubmit={(v) => setErr(e?.tryGate(v) ?? '')} />
    </div>
  );
}

const TITLES = { board: 'BLACKBOARD', drawer: 'FILING CABINET', riddle: 'OLD BOOK', terminal: 'COMPUTER', gate: 'EXIT GATE' } as const;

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
