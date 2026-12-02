import { pick, rand } from './constants';
import type { GameEngine } from './GameEngine';

interface EventDef { id: string; weight: number; cooldown: number; can: (e: GameEngine) => boolean; run: (e: GameEngine) => void }

const EVENTS: EventDef[] = [
  {
    id: 'flicker', weight: 3, cooldown: 50, can: () => true,
    run: (e) => { e.hallDark = rand(8, 13); e.say('The hallway lights flicker, then die...'); e.audio.powerOff(); },
  },
  {
    id: 'steps', weight: 3, cooldown: 40, can: (e) => !e.player.hidden,
    run: (e) => {
      const p = e.player, bx = Math.sin(p.yaw), bz = Math.cos(p.yaw); // behind = +sin, +cos
      e.say('Footsteps right behind you...');
      for (let i = 0; i < 6; i++) {
        const d = 7 - i * 1.0;
        e.later(i * 0.55, () => {
          let x = e.player.x + bx * d, z = e.player.z + bz * d;
          if (e.map.circleHits(x, z, 0.3, true)) { x = e.player.x; z = e.player.z; }
          e.audio.monsterStep(x, z);
        });
      }
    },
  },
  {
    id: 'slam', weight: 3, cooldown: 45, can: (e) => e.nearestClosableDoor(10) !== null,
    run: (e) => { const d = e.nearestClosableDoor(10); if (d) { e.setDoor(d, false, 'event'); e.say('A door slams shut by itself!'); } },
  },
  {
    id: 'laugh', weight: 3, cooldown: 60, can: () => true,
    run: (e) => { e.audio.laugh(); e.say('📢 Minh Du\'s laughter crackles from the school speakers...'); },
  },
  {
    id: 'shuffle', weight: 2, cooldown: 70, can: () => true,
    run: (e) => { if (e.items.shuffleOne(e.player.x, e.player.z)) e.say('Something was moved somewhere in the school...'); },
  },
  {
    id: 'appear', weight: 2, cooldown: 90,
    can: (e) => e.map.roomAtWorld(e.player.x, e.player.z) === 0 && (e.ai.state === 'patrol' || e.ai.state === 'idle') && e.ai.dist > 24 && e.time > 40,
    run: (e) => {
      const west = e.player.x > 44; // appear at the far end of the hallway
      const x = west ? 5 : 81, z = 31;
      e.ai.teleport(x, z, 'stare');
      e.say('Minh Du is standing at the end of the hallway...'); e.audio.stinger();
    },
  },
  {
    id: 'blackout', weight: 2, cooldown: 120, can: (e) => e.power && e.blackout <= 0,
    run: (e) => { e.blackout = rand(14, 20); e.say('The power is cut across the whole school!'); e.audio.powerOff(); },
  },
];

export class EventManager {
  private next = rand(50, 65);
  private last = new Map<string, number>();
  update(_dt: number, e: GameEngine) {
    if (e.time < this.next || e.player.hidden && Math.random() < 0.3) return;
    const ok = EVENTS.filter((ev) => e.time - (this.last.get(ev.id) ?? -999) > ev.cooldown && ev.can(e));
    const total = ok.reduce((s, ev) => s + ev.weight, 0);
    if (total > 0) {
      let r = Math.random() * total;
      const chosen = ok.find((ev) => (r -= ev.weight) <= 0) ?? pick(ok);
      chosen.run(e);
      this.last.set(chosen.id, e.time);
    }
    this.next = e.time + (e.chapter === 3 ? rand(15, 28) : rand(24, 45));
  }
}
