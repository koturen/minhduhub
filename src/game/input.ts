export const input = {
  keys: new Set<string>(),
  pressed: new Set<string>(),
  lookX: 0, lookY: 0,
  moveX: 0, moveY: 0,
  touchRun: false, touchCrouch: false,
  consume(code: string): boolean { return this.pressed.delete(code); },
  reset() { this.keys.clear(); this.pressed.clear(); this.lookX = 0; this.lookY = 0; this.moveX = 0; this.moveY = 0; this.touchRun = false; this.touchCrouch = false; },
};

let handlers: Array<[string, EventListener]> = [];

export function attachInput() {
  if (handlers.length || typeof window === 'undefined') return;
  const kd = (e: Event) => {
    const k = e as KeyboardEvent;
    if (k.repeat) return;
    input.keys.add(k.code);
    input.pressed.add(k.code);
    if (['Space', 'ArrowUp', 'ArrowDown', 'Tab'].includes(k.code)) k.preventDefault();
  };
  const ku = (e: Event) => input.keys.delete((e as KeyboardEvent).code);
  const mm = (e: Event) => {
    if (!document.pointerLockElement) return;
    const m = e as MouseEvent;
    input.lookX += m.movementX; input.lookY += m.movementY;
  };
  const blur = () => input.keys.clear();
  handlers = [['keydown', kd], ['keyup', ku], ['mousemove', mm], ['blur', blur]];
  handlers.forEach(([n, h]) => window.addEventListener(n, h));
}

export function detachInput() {
  handlers.forEach(([n, h]) => window.removeEventListener(n, h));
  handlers = [];
  input.reset();
}
