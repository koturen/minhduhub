Escape from Minh Du - audio files
=================================
Replace these placeholder files with your own sounds (keep the file names, or edit
src/game/audioConfig.ts to point somewhere else). mp3 / ogg / wav all work.

  jumpscare.mp3            one-shot, played when Minh Du catches you
  minhdu_approaching.mp3   seamless LOOP, fades in as he gets closer
  minhdu_near.mp3          seamless LOOP, louder and more intense when he is very close

Tips: loops should be seamless (ogg/wav loop more cleanly than mp3). If a file is missing or
broken the game falls back to built-in synthesised sounds and keeps running.
Optional cues (jump sound, ambient music) are configured in audioConfig.ts: set `file` to enable.
