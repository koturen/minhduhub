import { BACKPACK } from './gameConfig';

/**
 * CENTRAL GAME CONFIGURATION for items, flashlight, keys and the Electric Pulse gadget.
 * Edit values here – they are not duplicated in other files.
 *
 * Proximity effects, camera shake, jumping, HUD timings and battery numbers live in `gameConfig.ts`;
 * everything from that file is re-exported below, so `import { ... } from './config'` reaches every setting.
 *
 * Distances are WORLD units (1 map cell = 2 units, see constants.ts CELL).
 * Times are seconds of game time (timers pause while the game is paused).
 */

/** How long Minh Du stays disabled after a successful pulse (seconds). */
export const PULSE_DURATION = 10;

export type RoomKey = 'hall' | 'classA' | 'classB' | 'teachers' | 'lab' | 'library' | 'bath' | 'storage' | 'security' | 'lobby';

export interface SpawnRule {
  /** [min, max] copies per run (inclusive). Unique items (flashlight, device, keys, cards, notes) are capped at 1. */
  count: [number, number];
  /** 0..1 probability that this rule spawns at all. Ignored for ids listed in `guaranteed`. */
  chance: number;
  /** Rooms the item may appear in, or 'any'. */
  rooms: RoomKey[] | 'any';
  /** Override the global minimum distance from the player's start for this item. */
  minPlayerDistance?: number;
}

export const GAME_CONFIG = {
  // ------------------------------------------------------------ Electric Pulse
  pulse: {
    duration: PULSE_DURATION,    // seconds Minh Du is disabled (edit PULSE_DURATION above)
    maxCharges: 3,               // hard cap on stored charges
    startCharges: 3,             // charges when the device is first picked up (clamped to maxCharges)
    range: 12,                   // effective radius in world units
    cooldown: 2.5,               // seconds between two activations
    recoveryImmunity: 5,         // seconds after waking during which he cannot be disabled again (anti-lock)
    requireLineOfSight: false,   // true = walls block the pulse
    allowFireWithoutTarget: false, // false = refuse (and keep the charge) when Minh Du is out of range
  },

  // ------------------------------------------------------------ Flashlight
  flashlight: {
    startsOwned: false,          // false = must be found; true = player begins with it
    startBattery: 100,           // 0-100
    drainPerSecond: 1.15,        // battery % lost per second while on
    lowBatteryThreshold: 15,     // below this % the beam flickers
    batteryRestore: BACKPACK.batteryRecharge, // % restored by one battery (value lives in gameConfig.ts BACKPACK)
    autoSwapBattery: true,       // use a stored battery automatically when the light dies
    intensity: 45,               // spotlight intensity
    distance: 26,                // beam length (world units)
    angle: 0.5,                  // beam half-angle (radians)
    penumbra: 0.55,              // soft edge 0..1
    decay: 1.4,                  // light fall-off
  },

  // ------------------------------------------------------------ Backpack
  backpack: {
    /** Max number of different stacks. Keep >= number of item types you spawn (9 by default). */
    capacity: 12,
    /** Largest stack of spare flashlight batteries (shared with the original game's battery cap). */
    maxBatteries: BACKPACK.maxBatteries,
  },

  // ------------------------------------------------------------ Controls (KeyboardEvent.code)
  controls: {
    pulse: 'Mouse0',        // fire the Electric Pulse: 'Mouse0' = left mouse button (pointer lock required), or any KeyboardEvent.code
    reload: 'KeyR',         // load an energy cell into the device / put a battery into the flashlight
    backpack: 'Tab',		// The Backpack opens with B or Tab (handled by the engine together with the HUD button and touch button).
  },

  // ------------------------------------------------------------ Locked doors
  /**
   * door id (see mapData.ts DOORS) -> item id of the key/card that opens it.
   * Doors sharing one item open together. Use {} to disable key-locked doors completely.
   * Keys/cards are always spawned in the part of the map reachable WITHOUT any locked door.
   */
  doorLocks: {
    'd-st': 'key_storage', 'd-bathst': 'key_storage', // Storage room
    'd-l': 'card_lab', 'd-tl': 'card_lab',             // Computer lab
  } as Record<string, string>,

  // ------------------------------------------------------------ Item spawning
  spawn: {
    /** Items never appear closer than this to the player's start position (world units). */
    minPlayerDistance: 4,
    /** Minimum gap between any two items (also counts the furniture-spot items). */
    minItemSpacing: 2.4,
    /** Chance (0..1) that an item lies on a piece of furniture instead of the floor. */
    surfaceChance: 0.45,
    /** Batteries hidden on furniture spots by ItemManager (original game: 3). Together with the loose battery from `table.battery` the default is still 3 per run. */
<<<<<<< HEAD
=======
    spotBatteries: 2,
    /** Batteries hidden on furniture spots by ItemManager (original game: 3, now 0). Loose batteries come from `table.battery`. */
>>>>>>> 22cbfd18e7becb52a8ee182e32ff3919e70aa755
    spotBatteries: 3,
    /** Rooms where nothing may spawn. */
    excludeRooms: [] as RoomKey[],
    /** Hand-placed extra spawn points (map cells). Invalid cells are ignored. */
    extraPoints: [] as { cell: [number, number] }[],
    /** What spawns, how many, how likely, and where. `rooms` is strict: if an item cannot fit in its rooms it is skipped. Add your own ids after registering them in items.ts. */
    table: {
      flashlight:   { count: [1, 1], chance: 1,    rooms: ['classA', 'classB', 'hall'], minPlayerDistance: 2.5 },
<<<<<<< HEAD
=======
      pulse_device: { count: [1, 1], chance: 1,    rooms: ['lab'] }, // lab is behind the card_lab lock; that card always spawns outside it
      energy_cell:  { count: [2, 3], chance: 0,    rooms: 'any' },
      battery:      { count: [1, 1], chance: 1,    rooms: 'any' },
>>>>>>> 22cbfd18e7becb52a8ee182e32ff3919e70aa755
      pulse_device: { count: [1, 1], chance: 1,    rooms: 'lab' },
      energy_cell:  { count: [2, 3], chance: 0,    rooms: 'any' },
      battery:      { count: [1, 2], chance: 1,    rooms: 'any' },
      key_storage:  { count: [1, 1], chance: 1,    rooms: 'any' },
      card_lab:     { count: [1, 1], chance: 1,    rooms: 'any' },
      note_guard:   { count: [1, 1], chance: 0.85, rooms: 'any' },
      note_diary:   { count: [1, 1], chance: 0.85, rooms: 'any' },
      note_pulse:   { count: [1, 1], chance: 0.85, rooms: 'any' },
    } as Record<string, SpawnRule>,
    /** Always spawn (chance ignored), placed first, and only in the always-reachable area. */
    guaranteed: ['flashlight', 'pulse_device', 'key_storage', 'card_lab'] as string[],
  },

  // ------------------------------------------------------------ Optional external 3D models
  /**
   * Optional .glb files that replace the built-in placeholder model of a kind.
   * Example: { key: '/models/key.glb' }. Missing/broken files silently fall back to the placeholder.
   * Kinds: flashlight, key, card, battery, energy, note, pulse, fuse, phone
   */
  modelOverrides: {} as Record<string, string>,
};

export type GameConfig = typeof GAME_CONFIG;

/** Short on-screen label for a control code, e.g. 'Mouse0' -> 'LMB', 'KeyR' -> 'R'. */
export function keyLabel(code: string): string {
  if (code === 'Mouse0') return 'LMB';
  if (code === 'Mouse2') return 'RMB';
  return code.replace(/^Key|^Digit/, '');
}

/** Everything from the original tuning file (proximity, shake, jump, battery, HUD) is reachable from here too. */
export * from './gameConfig';
