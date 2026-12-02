# Escape from Minh Du – configuration guide

## Your own audio
Files live in `public/assets/audio/`. Replace the placeholders, keeping the file names:

| File | Type | When it plays |
|---|---|---|
| `jumpscare.mp3` | one-shot | when Minh Du catches you (only if "Jump scare" is on) |
| `minhdu_approaching.mp3` | seamless loop | fades in as he gets closer |
| `minhdu_near.mp3` | seamless loop | louder and more intense when he is very close |

mp3 / ogg / wav all work. To use other paths or names, edit `src/game/audioConfig.ts`.
Optional cues: `jump` (jump sound) and `ambient` (background music): set their `file` to a path to enable them;
leave `''` to keep the built-in synthesised sound.

Per cue you can set: `volume`, `cooldownMs` (minimum gap between plays), `maxPlays` (per run),
`allowOverlap`, `delayMs`, `startOffsetSec`, `maxDurationSec`, `playbackRate`.
If a file is missing or broken the game falls back to the built-in sound and keeps running.

## Gameplay / effect tuning – `src/game/gameConfig.ts`
- `PROXIMITY.distances` – distances (world units, 1 cell = 2) for approaching / close / extreme / contact.
- `PROXIMITY.vignette | tint | noise | glitch | shake | heartbeatBpm | audioApproaching | audioNear | audioRate`
  – strength at levels 0..3 (far, close-distance, extreme-distance, contact). Values in between are interpolated.
- `SHAKE` – camera shake amplitude and frequency.
- `JUMP` – `height`, `cooldown`, `gravity`, `airControl`, `sound`, `takeoffNoise`, `landNoise`.
- `BACKPACK` – battery recharge % and carry limit. `HUD` – hint and notification durations.

## Items, flashlight, keys and Electric Pulse – `src/game/config.ts`
`config.ts` also re-exports everything from `gameConfig.ts`, so one import reaches every setting. See `ITEMS_AND_PULSE.md` for the pulse duration (`PULSE_DURATION`), charges, range, cooldown, spawn table, locked doors and model overrides.

## Player settings (Settings menu, saved in the browser)
Master / Music / Sound Effects volume, Mouse Sensitivity, Camera Shake, Screen Effects, Heartbeat indicator,
Jump scare, Minimap, Graphics quality, Brightness. Defaults are in `src/game/SaveManager.ts`.

## Controls
WASD move · Shift run · Ctrl/C crouch · Space jump · E interact · F flashlight · B or Tab backpack ·
R reload (energy cell into the Electric Pulse device if it needs one, otherwise a battery into the flashlight) · **Left Mouse Button fires the Electric Pulse** · M minimap · H toggle control hint · ESC pause.
The pulse only fires while you are actually playing (pointer locked): clicks are ignored in the Backpack, puzzles, Pause and Settings. The touch Pulse button sends the same input code.
