# Escape from Minh Đù – Items, Flashlight, Keys & Electric Pulse

All tunable values live in **`src/game/config.ts`**. Nothing is duplicated elsewhere.

## Files

**New**
| File | Purpose |
|---|---|
| `src/game/config.ts` | Central configuration (`PULSE_DURATION` at the top) |
| `src/game/items.ts` | Item registry: id, name, description, icon, model kind, stack size, note text |
| `src/game/Backpack.ts` | Stack-based Backpack with capacity |
| `src/game/WorldItems.ts` | Random spawner (walkable cells / furniture tops only) |
| `src/game/PulseSystem.ts` | Pulse device: charges, cooldown, activation, ring effects |
| `src/game/scene/models.ts` | Procedural 3D placeholder models, glow halo, optional `.glb` overrides |
| `src/game/scene/GadgetFx.tsx` | Expanding pulse rings + first-person device model/animation |
| ~~`ui/BackpackUI.tsx`~~ | removed in the merge – the original `ui/Backpack.tsx` is the only Backpack UI |
| `tests/items.test.ts` | New test suite (`npm test`) |

**Modified**
`GameEngine.ts` (pickup, keys, input, HUD), `MinhDuAI.ts` (Disabled state), `PlayerController.ts` (flashlight rules/config), `MapManager.ts` (key-locked doors), `ItemManager.ts` (battery count from config), `store.ts` (HUD fields), `AudioManager.ts` (pulse sounds), `scene/Dynamic.tsx` (item rendering, disabled look), `scene/Rig.tsx` (flashlight from config), `scene/GameCanvas.tsx`, `ui/HUD.tsx`, `ui/TouchControls.tsx`, `ui/Menus.tsx` (how-to text), `game.css`, `package.json` (`npm test`).

## Controls
`E` pick up / interact · `F` flashlight · **Left Mouse Button** fire Electric Pulse (needs pointer lock, i.e. while actually playing; ignored when the Backpack, a puzzle, Pause or Settings is open) · `R` load energy cell / battery · `B` or `Tab` open the Backpack. (`controls.pulse` / `controls.reload` in the config: use `'Mouse0'` for the left mouse button or any `KeyboardEvent.code`.) The touch Pulse button still works because it sends the same configured control. Touch buttons were added.

## How it works

**Items.** Every item is registered in `items.ts` (unique `id`, name, description, icon, 3D model kind, colour, stack size). To add one: `registerItem({...})`, then add a line in `GAME_CONFIG.spawn.table`. Loose items hover, spin and glow; picking one up plays a burst effect and updates the Backpack/HUD at once.

**Backpack.** Stacks (batteries and energy cells stack to 9). `backpack.capacity` limits the number of stacks; when full the prompt reads "Ba lô đầy" and the item stays. The original quest items (key pieces, fuse, ID card, code, phone) still use the existing slots row; the new Backpack row sits above it.

**Spawning.** At game start `WorldItems` flood-fills the map from the player start, then picks floor cells or the tops of ordinary furniture (never walls, doorways, solid furniture, lockers, or the exit zone). Items keep `minItemSpacing` apart, away from the player start (`minPlayerDistance`) and from the furniture-spot items. Flashlight, device, key and card are *guaranteed* and are only placed where they can always be obtained: keys and cards in the area reachable **without** any locked door, other quest items (e.g. the Pulse device in the lab) also behind doors whose key is guaranteed to spawn outside, so a required item can never be locked away. Layouts change every playthrough.

**Keys / doors.** `doorLocks` maps a door id to the item that opens it. By default the Storage room (`key_storage`) and the Computer lab (`card_lab`) are locked. One key opens every door in its group and is used up. The original ID-card lock on the security room is unchanged. Set `doorLocks: {}` to disable key locks completely.

**Flashlight.** Must be found (`startsOwned: false`); `F` toggles. Intensity, beam distance/angle, drain, low-battery flicker and battery restore are all in config. When it dies, a stored battery is swapped in automatically (`autoSwapBattery`), or press `R`.

**Electric Pulse.** Max 3 charges (`maxCharges`). LMB fires: exactly 1 charge is used, a circular blue pulse expands, and if Minh Đù is within `range` he becomes **Disabled** for `PULSE_DURATION` seconds. While disabled he does not move, see, hear or catch the player; his position, path and state are untouched and are restored on waking (an escape alarm that arrives while he is disabled is applied when he wakes). Safeguards: firing while he is already disabled, during the `cooldown`, or during the `recoveryImmunity` window after he wakes is refused **and costs nothing**; the timer never extends, so the AI can never be locked permanently. By default firing with no target in range is also refused for free (`allowFireWithoutTarget`). Energy cells recharge the device (+1 each, never above the max); one picked up at full charge is stored and loaded with `R`.

## Adjusting values (`src/game/config.ts`)
| What | Where |
|---|---|
| AI interruption duration | `PULSE_DURATION` (top of file) |
| Max / starting charges | `pulse.maxCharges`, `pulse.startCharges` |
| Device range, cooldown, immunity | `pulse.range`, `pulse.cooldown`, `pulse.recoveryImmunity` |
| Item quantities | `spawn.table.<item>.count` = `[min, max]` |
| Item probabilities | `spawn.table.<item>.chance` (0–1); `spawn.guaranteed` always spawn |
| Allowed rooms per item | `spawn.table.<item>.rooms` (`'any'` or room keys, strict). Default: `pulse_device` only in `['lab']` |
| Forbidden rooms / extra points | `spawn.excludeRooms`, `spawn.extraPoints` (map cells) |
| Spacing / distance from player | `spawn.minItemSpacing`, `spawn.minPlayerDistance` |
| On furniture vs floor | `spawn.surfaceChance` |
| Hidden batteries | `spawn.spotBatteries` |
| Flashlight | `flashlight.*` |
| Backpack size | `backpack.capacity` |
| Locked doors | `doorLocks` |
| External models | `modelOverrides` e.g. `{ key: '/models/key.glb' }` (missing files fall back to placeholders) |

## Tests
`npm test` runs `map`, `engine` and the new `items` suite: 300 random layouts (valid cells, no overlap, no duplicates, reachable, quest items never behind locks), collecting every item, Backpack and HUD updates, capacity, keys/doors, flashlight, charges (max 3, exactly one per shot), disabled duration and recovery, preserved position/state, and a 10-minute pulse-spam run proving no permanent lock.


## After the merge
The merged game uses the original Backpack panel (`ui/Backpack.tsx`, B / Tab) for every collectible; `Backpack.ts` is only the data store behind it. Spare batteries live in the same stack (`bag` 'battery'); `engine.batteryCount` is a compatibility accessor. The Electric Pulse HUD, the 'Minh Du disabled' timer and the blue flash are in `ui/HUD.tsx`.
